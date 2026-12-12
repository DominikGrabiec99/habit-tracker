import { sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { addDays, dayNumber } from '@/shared/date'
import { ALL_DAYS_MASK, countDueDays, heatmapFrom, HEATMAP_DAYS, STREAK_WINDOW_DAYS } from '@/shared/habits'
import type { Db } from '../client'

/** Numer dnia (dni od pn 2000-01-03) kolumny z datą — odpowiednik `dayNumber()`. */
export const DAY_NO = (col: string) => `CAST(julianday(${col}) - 2451546.5 AS INTEGER)`

/** Liczba ustawionych bitów (0–6) w wyrażeniu SQL `x`. */
export function popcount7(x: string): string {
  return `(${[0, 1, 2, 3, 4, 5, 6].map((i) => `((${x} >> ${i}) & 1)`).join(' + ')})`
}

/** Liczba dni należnych (wg maski `m`) o numerze <= `d`; odpowiednik `dueOrdinal()` z shared/habits. */
export function dueOrdinalSql(d: string, m: string): string {
  return `((${d}) / 7 * ${popcount7(m)} + ${popcount7(`((${m}) & ((2 << ((${d}) % 7)) - 1))`)})`
}

/**
 * `db.all(sql)` nie działa w `db.batch()` (drizzle d1), a SELECT z podzapytania — tak. Raw SQL (z CTE)
 * owijamy więc w `SELECT ... FROM (<raw>)`, co daje zapytanie możliwe do dołączenia do batcha.
 */
function selectStreakRows(db: Db, body: SQL) {
  return db
    .select({
      habit_id: sql<number>`habit_id`,
      longest: sql<number>`longest`,
      current: sql<number>`current`,
      streak_before: sql<number>`streak_before`,
      capped: sql<number>`capped`,
    })
    .from(sql`(${body}) AS streaks`)
}

export const streakRowSchema = z.object({
  habit_id: z.number().int(),
  longest: z.number().int(),
  current: z.number().int(),
  streak_before: z.number().int(),
  /** 1 = obecna seria sięga początku okna (wartość może być zaniżona). */
  capped: z.number().int(),
})
export type StreakRow = z.infer<typeof streakRowSchema>

export interface StreakScope {
  /** `ids`: konkretny nawyk (szczegół) albo `null` = wszystkie aktywne (lista, Dziś). */
  habitId: number | null
  /** Dolna granica okna (YYYY-MM-DD); szczegół liczy bez okna. */
  from: string
  today: string
  /** `true` = `from` to okno (nie początek historii) — wtedy wykrywamy serię uciętą oknem. */
  windowed?: boolean
}

export function streakWindowFrom(today: string): string {
  return addDays(today, -STREAK_WINDOW_DAYS)
}

function habitFilter(habitId: number | null): SQL {
  return habitId === null ? sql`h.archived_at IS NULL` : sql`h.id = ${habitId}`
}

/** Filtr po `habit_logs.habit_id` (prefiks PK `(habit_id, date)`), bez skanu logów archiwalnych nawyków. */
function logHabitFilter(habitId: number | null): SQL {
  return habitId === null
    ? sql`hl.habit_id IN (SELECT id FROM habits WHERE archived_at IS NULL)`
    : sql`hl.habit_id = ${habitId}`
}

/**
 * Serie dzienne (daily/weekdays): kolejne NALEŻNE dni z `done`; dni nienależne nie przerywają,
 * `freeze` mostkuje (nie wydłuża), `skipped`/brak wpisu przerywa. Dziś bez wpisu nie przerywa.
 * Dzisiejszy `skipped` na dniu należnym zeruje `current`/`streak_before` (`longest` zostaje);
 * `skipped` na dniu nienależnym jest ignorowany. Czyta tylko `done`/`freeze` (+ dzisiejszy `skipped`).
 * `capped` = obecna seria zaczyna się na pierwszym dniu należnym okna (przy `windowed`).
 */
export function dailyStreaksQuery(db: Db, scope: StreakScope) {
  const yd = dayNumber(scope.today) - 1
  const ord = (d: string) => dueOrdinalSql(d, 'm')
  const todayDow = dayNumber(scope.today) % 7
  const capCond = scope.windowed
    ? sql.raw(`start_ord <= ${ord(String(dayNumber(scope.from) - 1))} + 1`)
    : sql.raw('0')
  return selectStreakRows(db, sql`
    WITH l AS (
      SELECT hl.habit_id AS habit_id, hl.date AS date, hl.status AS status, COALESCE(h.schedule_days, ${ALL_DAYS_MASK}) AS m,
             ${sql.raw(DAY_NO('hl.date'))} AS d
      FROM habit_logs hl JOIN habits h ON h.id = hl.habit_id
      WHERE ${logHabitFilter(scope.habitId)}
        AND h.schedule_type <> 'per_week'
        AND hl.date BETWEEN ${scope.from} AND ${scope.today}
        AND hl.status IN ('done', 'freeze')
    ),
    sk AS (
      SELECT hl.habit_id AS habit_id
      FROM habit_logs hl JOIN habits h ON h.id = hl.habit_id
      WHERE ${logHabitFilter(scope.habitId)}
        AND h.schedule_type <> 'per_week'
        AND hl.date = ${scope.today}
        AND hl.status = 'skipped'
        AND ((COALESCE(h.schedule_days, ${ALL_DAYS_MASK}) >> ${todayDow}) & 1) = 1
    ),
    o AS (
      SELECT habit_id, date, status, m, ${sql.raw(ord('d'))} AS ord FROM l WHERE ((m >> (d % 7)) & 1) = 1
    ),
    g AS (
      SELECT habit_id, date, status, m, ord,
             ord - ROW_NUMBER() OVER (PARTITION BY habit_id ORDER BY ord) AS grp
      FROM o
    ),
    runs AS (
      SELECT habit_id, m, MIN(ord) AS start_ord, MAX(ord) AS end_ord,
             SUM(status = 'done') AS len,
             SUM(status = 'done' AND date = ${scope.today}) AS today_done
      FROM g GROUP BY habit_id, grp
    )
    SELECT habit_id,
           MAX(len) AS longest,
           CASE WHEN habit_id IN (SELECT habit_id FROM sk) THEN 0
                ELSE MAX(CASE WHEN end_ord >= ${sql.raw(ord(String(yd)))} THEN len ELSE 0 END) END AS current,
           CASE WHEN habit_id IN (SELECT habit_id FROM sk) THEN 0
                ELSE MAX(CASE WHEN end_ord >= ${sql.raw(ord(String(yd)))} THEN len - today_done ELSE 0 END) END AS streak_before,
           CASE WHEN habit_id IN (SELECT habit_id FROM sk) THEN 0
                ELSE MAX(CASE WHEN end_ord >= ${sql.raw(ord(String(yd)))} AND ${capCond} THEN 1 ELSE 0 END) END AS capped
    FROM runs GROUP BY habit_id
  `)
}

/**
 * Serie tygodniowe (per_week, tydzień pn–nd): tydzień zaliczony gdy done >= per_week (+1);
 * neutralny gdy done < pw, ale done + freeze >= pw, oraz tydzień z `start_date`; inny tydzień przerywa.
 * Bieżący tydzień nie przerywa. Wynik w tygodniach.
 */
export function weeklyStreaksQuery(db: Db, scope: StreakScope) {
  const wt = Math.floor(dayNumber(scope.today) / 7)
  return selectStreakRows(db, sql`
    WITH h2 AS (
      SELECT h.id AS id, h.per_week AS pw, ${sql.raw(DAY_NO('h.start_date'))} / 7 AS sw
      FROM habits h WHERE ${habitFilter(scope.habitId)} AND h.schedule_type = 'per_week'
    ),
    agg AS (
      SELECT hl.habit_id AS habit_id, ${sql.raw(DAY_NO('hl.date'))} / 7 AS w,
             SUM(hl.status = 'done') AS done, SUM(hl.status = 'freeze') AS fr
      FROM habit_logs hl
      WHERE hl.habit_id IN (SELECT id FROM h2)
        AND hl.date BETWEEN ${scope.from} AND ${scope.today}
        AND hl.status IN ('done', 'freeze')
      GROUP BY hl.habit_id, w
    ),
    cand AS (
      SELECT habit_id, w, done, fr FROM agg
      UNION ALL SELECT id, sw, 0, 0 FROM h2
      UNION ALL SELECT id, ${wt}, 0, 0 FROM h2
    ),
    wk AS (SELECT habit_id, w, SUM(done) AS done, SUM(fr) AS fr FROM cand GROUP BY habit_id, w),
    ok AS (
      SELECT wk.habit_id AS habit_id, wk.w AS w, (wk.done >= h2.pw) AS success
      FROM wk JOIN h2 ON h2.id = wk.habit_id
      WHERE wk.done >= h2.pw OR wk.done + wk.fr >= h2.pw OR wk.w = h2.sw OR wk.w = ${wt}
    ),
    g AS (
      SELECT habit_id, w, success, w - ROW_NUMBER() OVER (PARTITION BY habit_id ORDER BY w) AS grp FROM ok
    ),
    runs AS (SELECT habit_id, MAX(w) AS end_w, SUM(success) AS len FROM g GROUP BY habit_id, grp)
    SELECT habit_id,
           MAX(len) AS longest,
           MAX(CASE WHEN end_w = ${wt} THEN len ELSE 0 END) AS current,
           0 AS streak_before,
           0 AS capped
    FROM runs GROUP BY habit_id
  `)
}

export function parseStreakRows(rows: unknown): Map<number, StreakRow> {
  const parsed = z.array(streakRowSchema).parse(rows)
  return new Map(parsed.map((r) => [r.habit_id, r]))
}

const dailyAggSchema = z.object({ done: z.number().nullable(), fr: z.number().nullable(), has_today: z.number().nullable() })

/** Agregat do % realizacji (nawyk dzienny/weekdays) w oknie [from, today], tylko dni należne. */
export function dailyCompletionQuery(db: Db, habitId: number, mask: number, from: string, today: string) {
  return db
    .select({ done: sql<number | null>`done`, fr: sql<number | null>`fr`, has_today: sql<number | null>`has_today` })
    .from(sql`(
    SELECT SUM(status = 'done') AS done, SUM(status = 'freeze') AS fr, SUM(date = ${today}) AS has_today
    FROM habit_logs
    WHERE habit_id = ${habitId} AND date BETWEEN ${from} AND ${today}
      AND ((${mask} >> (${sql.raw(DAY_NO('date'))} % 7)) & 1) = 1
  ) AS completion`)
}

export function dailyCompletionRate(rows: unknown, startDate: string, mask: number, today: string): number | null {
  const agg = dailyAggSchema.parse((rows as unknown[])[0] ?? { done: 0, fr: 0, has_today: 0 })
  const windowFrom = heatmapFrom(today)
  const from = startDate > windowFrom ? startDate : windowFrom
  const end = (agg.has_today ?? 0) > 0 ? today : addDays(today, -1)
  const due = countDueDays(from, end, mask)
  const denominator = due - (agg.fr ?? 0)
  if (denominator <= 0) return null
  return (agg.done ?? 0) / denominator
}

const weeklyAggSchema = z.array(z.object({ w: z.number().int(), done: z.number(), fr: z.number() }))

/** Agregat tygodniowy do % realizacji (per_week): done/freeze na tydzień w oknie. */
export function weeklyCompletionQuery(db: Db, habitId: number, from: string, today: string) {
  return db
    .select({ w: sql<number>`w`, done: sql<number>`done`, fr: sql<number>`fr` })
    .from(sql`(
    SELECT ${sql.raw(DAY_NO('date'))} / 7 AS w, SUM(status = 'done') AS done, SUM(status = 'freeze') AS fr
    FROM habit_logs
    WHERE habit_id = ${habitId} AND date BETWEEN ${from} AND ${today} AND status IN ('done', 'freeze')
    GROUP BY w
  ) AS completion`)
}

export function weeklyCompletionRate(rows: unknown, startDate: string, perWeek: number, today: string): number | null {
  const byWeek = new Map(weeklyAggSchema.parse(rows).map((r) => [r.w, r]))
  const wt = Math.floor(dayNumber(today) / 7)
  const sw = Math.floor(dayNumber(startDate) / 7)
  let numerator = 0
  let denominator = 0
  for (let w = Math.max(wt - (HEATMAP_DAYS / 7 - 1), sw); w <= wt; w++) {
    const agg = byWeek.get(w) ?? { done: 0, fr: 0 }
    const success = agg.done >= perWeek
    if (w === wt) {
      if (success) {
        numerator++
        denominator++
      }
      continue
    }
    if (success) {
      numerator++
      denominator++
    } else if (w === sw || agg.done + agg.fr >= perWeek) {
      continue // tydzień neutralny
    } else {
      denominator++
    }
  }
  return denominator === 0 ? null : numerator / denominator
}
