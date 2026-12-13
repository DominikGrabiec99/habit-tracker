import { sql } from 'drizzle-orm'
import type { DayRange } from '@/shared/habitValues'
import { ALL_DAYS_MASK } from '@/shared/habits'
import type { Db } from '../client'
import { DAY_NO } from './streaks'

/** Warunek SQL: dzień kolumny `date` jest należny wg maski dni (bity pn–nd). */
const dueOn = (mask: number) => sql`((${mask} >> (${sql.raw(DAY_NO('date'))} % 7)) & 1) = 1`

export interface ValuesTotals {
  curSum: number
  curExcl: number
  curHit: number
  prevSum: number
  prevExcl: number
  prevHit: number
  todayLogged: number
}

/**
 * Sumy bieżącego i poprzedniego okresu w jednym wierszu (PK `habit_logs(habit_id, date)`): suma wartości z dni
 * „zrobione/częściowe”, liczba dni „wolne/pominięte” (wypadają z mianownika) i liczba dni z osiągniętym celem.
 * Tylko dni należne i od `start_date`. `todayLogged` = czy dziś jest już wpis (dziś bez wpisu nie liczy się jako 0).
 */
export function valuesTotalsQuery(db: Db, habitId: number, startDate: string, mask: number, cur: DayRange, prev: DayRange) {
  return db
    .select({
      curSum: sql<number>`cur_sum`,
      curExcl: sql<number>`cur_excl`,
      curHit: sql<number>`cur_hit`,
      prevSum: sql<number>`prev_sum`,
      prevExcl: sql<number>`prev_excl`,
      prevHit: sql<number>`prev_hit`,
      todayLogged: sql<number>`today_logged`,
    })
    .from(sql`(
      SELECT
        COALESCE(SUM(CASE WHEN date >= ${cur.from} AND status IN ('done', 'partial') THEN value ELSE 0 END), 0) AS cur_sum,
        COALESCE(SUM(CASE WHEN date >= ${cur.from} AND status IN ('freeze', 'skipped') THEN 1 ELSE 0 END), 0) AS cur_excl,
        COALESCE(SUM(CASE WHEN date >= ${cur.from} AND status = 'done' THEN 1 ELSE 0 END), 0) AS cur_hit,
        COALESCE(SUM(CASE WHEN date <= ${prev.to} AND status IN ('done', 'partial') THEN value ELSE 0 END), 0) AS prev_sum,
        COALESCE(SUM(CASE WHEN date <= ${prev.to} AND status IN ('freeze', 'skipped') THEN 1 ELSE 0 END), 0) AS prev_excl,
        COALESCE(SUM(CASE WHEN date <= ${prev.to} AND status = 'done' THEN 1 ELSE 0 END), 0) AS prev_hit,
        COALESCE(SUM(CASE WHEN date = ${cur.to} THEN 1 ELSE 0 END), 0) AS today_logged
      FROM habit_logs
      WHERE habit_id = ${habitId} AND date BETWEEN ${prev.from} AND ${cur.to}
        AND date >= ${startDate} AND ${dueOn(mask)}
    ) AS totals`)
}

/** Średnie tygodniowe (zakres 12 tygodni): suma wartości i dni „wolne/pominięte” per tydzień (dni od 2000-01-03 / 7). */
export function weeklyValuesQuery(db: Db, habitId: number, startDate: string, mask: number, cur: DayRange) {
  return db
    .select({ w: sql<number>`w`, sum: sql<number>`sum_value`, excl: sql<number>`excl` })
    .from(sql`(
      SELECT ${sql.raw(DAY_NO('date'))} / 7 AS w,
             COALESCE(SUM(CASE WHEN status IN ('done', 'partial') THEN value ELSE 0 END), 0) AS sum_value,
             COALESCE(SUM(CASE WHEN status IN ('freeze', 'skipped') THEN 1 ELSE 0 END), 0) AS excl
      FROM habit_logs
      WHERE habit_id = ${habitId} AND date BETWEEN ${cur.from} AND ${cur.to}
        AND date >= ${startDate} AND ${dueOn(mask)}
      GROUP BY w
    ) AS weekly`)
}

export interface ProgressionWindow extends DayRange {
  habitId: number
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Dla każdego okna (7 ostatnich należnych dni nawyku) liczba dni z wartością >= obecny cel. Wynik 7 = cel osiągany
 * z rzędu; „wolne”/„pominięte” mają wartość 0, więc przerywają serię. Okna (≤ 50) wstawiane jako literały —
 * id to liczby całkowite, daty z `addDays`; limit D1 to 100 parametrów.
 */
export function progressionCountsQuery(db: Db, windows: readonly ProgressionWindow[]) {
  const values = windows
    .filter((w) => Number.isSafeInteger(w.habitId) && DAY_RE.test(w.from) && DAY_RE.test(w.to))
    .map((w) => `SELECT ${w.habitId} AS id, '${w.from}' AS f, '${w.to}' AS t`)
  // Bez okien: puste zapytanie, które nic nie czyta.
  const windowsSql = values.length > 0 ? values.join(' UNION ALL ') : `SELECT 0 AS id, '9999-12-31' AS f, '0000-01-01' AS t`
  return db
    .select({ habitId: sql<number>`habit_id`, days: sql<number>`days` })
    .from(sql`(
      SELECT hl.habit_id AS habit_id, COUNT(*) AS days
      FROM (${sql.raw(windowsSql)}) w
      JOIN habit_logs hl ON hl.habit_id = w.id AND hl.date BETWEEN w.f AND w.t
      JOIN habits h ON h.id = hl.habit_id
      WHERE h.type = 'quantity' AND h.target IS NOT NULL AND h.archived_at IS NULL
        AND hl.status IN ('done', 'partial') AND hl.value >= h.target
        AND hl.date >= h.start_date
        AND ((COALESCE(h.schedule_days, ${sql.raw(String(ALL_DAYS_MASK))}) >> (${sql.raw(DAY_NO('hl.date'))} % 7)) & 1) = 1
      GROUP BY hl.habit_id
    ) AS progression`)
}

/** Mapa habitId → liczba dni z osiągniętym celem w oknie. */
export function parseProgressionCounts(rows: readonly { habitId: number; days: number }[]): Map<number, number> {
  return new Map(rows.map((r) => [r.habitId, Number(r.days)]))
}
