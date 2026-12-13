import { isNull, sql } from 'drizzle-orm'
import { warsawDstWindow } from '@/shared/date'
import { ALL_DAYS_MASK } from '@/shared/habits'
import type { Db } from '../client'
import { habits } from '../schema'
import { DAY_NO } from './streaks'

/**
 * Aktywne nawyki z polami potrzebnymi do liczenia dni należnych.
 * `LIMIT 100`: aktywnych nawyków jest najwyżej MAX_ACTIVE_HABITS (50) — limit to zabezpieczenie przed
 * nieograniczonym odczytem (koszt wierszy D1), nigdy nie obcina realnych danych.
 */
export function statsHabitsQuery(db: Db) {
  return db
    .select({
      id: habits.id,
      name: habits.name,
      scheduleType: habits.scheduleType,
      scheduleDays: habits.scheduleDays,
      perWeek: habits.perWeek,
      startDate: habits.startDate,
      type: habits.type,
      target: habits.target,
      unit: habits.unit,
    })
    .from(habits)
    .where(isNull(habits.archivedAt))
    .limit(100)
}

/**
 * Wpisy `done`/`freeze` na dniach NALEŻNYCH nawyków dziennych i „wybranych dni”, zsumowane per dzień.
 * Zakres po indeksie `habit_logs(date)`.
 */
export function perDayLogsQuery(db: Db, from: string, to: string) {
  return db
    .select({ date: sql<string>`date`, done: sql<number>`done`, fr: sql<number>`fr` })
    .from(sql`(
      SELECT hl.date AS date, SUM(hl.status = 'done') AS done, SUM(hl.status = 'freeze') AS fr
      FROM habit_logs hl JOIN habits h ON h.id = hl.habit_id
      WHERE hl.date BETWEEN ${from} AND ${to}
        AND hl.status IN ('done', 'freeze')
        AND hl.date >= h.start_date
        AND h.archived_at IS NULL AND h.schedule_type <> 'per_week'
        AND ((COALESCE(h.schedule_days, ${ALL_DAYS_MASK}) >> (${sql.raw(DAY_NO('hl.date'))} % 7)) & 1) = 1
      GROUP BY hl.date
    ) AS per_day`)
}

/** `done`/`freeze` nawyków „X razy w tygodniu” per (nawyk, tydzień = dni od 2000-01-03 / 7). */
export function perWeekLogsQuery(db: Db, from: string, to: string) {
  return db
    .select({ habitId: sql<number>`habit_id`, w: sql<number>`w`, done: sql<number>`done`, fr: sql<number>`fr` })
    .from(sql`(
      SELECT hl.habit_id AS habit_id, ${sql.raw(DAY_NO('hl.date'))} / 7 AS w,
             SUM(hl.status = 'done') AS done, SUM(hl.status = 'freeze') AS fr
      FROM habit_logs hl JOIN habits h ON h.id = hl.habit_id
      WHERE hl.date BETWEEN ${from} AND ${to}
        AND hl.status IN ('done', 'freeze')
        AND hl.date >= h.start_date
        AND h.archived_at IS NULL AND h.schedule_type = 'per_week'
      GROUP BY hl.habit_id, w
    ) AS per_week`)
}

/** Nawyki z jakimkolwiek wpisem dziś — dziś bez wpisu nie wlicza się do mianownika (jak w etapie 2). */
export function loggedOnQuery(db: Db, day: string) {
  return db.select({ habitId: sql<number>`habit_id` }).from(sql`(SELECT habit_id FROM habit_logs WHERE date = ${day}) AS logged`)
}

/**
 * SQL zwracający dzień Warszawy (YYYY-MM-DD) dla kolumny z ISO UTC. Offset (+1 / +2 h) wynika z okien
 * czasu letniego policzonych w `shared/date` — w SQLite nie ma stref czasowych.
 */
function warsawDaySql(col: string, years: readonly number[]): string {
  const whens = years
    .map((y) => {
      const { start, end } = warsawDstWindow(y)
      return `WHEN ${col} >= '${start}' AND ${col} < '${end}' THEN '+2 hours'`
    })
    .join(' ')
  return `date(${col}, CASE ${whens} ELSE '+1 hour' END)`
}

/** Zadania główne zrobione w [fromUtc, toUtc): razem, na czas (dzień wykonania <= termin) i po terminie. */
export function tasksDoneQuery(db: Db, fromUtc: string, toUtc: string, years: readonly number[]) {
  const doneDay = warsawDaySql('t.completed_at', years)
  return db
    .select({ done: sql<number>`done`, onTime: sql<number>`on_time`, late: sql<number>`late` })
    .from(sql`(
      SELECT COUNT(*) AS done,
             COALESCE(SUM(t.date IS NOT NULL AND ${sql.raw(doneDay)} <= t.date), 0) AS on_time,
             COALESCE(SUM(t.date IS NOT NULL AND ${sql.raw(doneDay)} > t.date), 0) AS late
      FROM tasks t
      WHERE t.status = 'done' AND t.completed_at >= ${fromUtc} AND t.completed_at < ${toUtc}
        AND t.parent_id IS NULL
    ) AS done_tasks`)
}

/** Niezrobione zadania główne z terminem w [from, to] (indeks `tasks(status, date)`). */
export function tasksOpenQuery(db: Db, from: string, to: string) {
  return db
    .select({ open: sql<number>`open` })
    .from(sql`(
      SELECT COUNT(*) AS open FROM tasks t
      WHERE t.status = 'todo' AND t.date BETWEEN ${from} AND ${to} AND t.parent_id IS NULL
    ) AS open_tasks`)
}

export function journalAveragesQuery(db: Db, from: string, to: string) {
  return db
    .select({ avgMood: sql<number | null>`avg_mood`, avgEnergy: sql<number | null>`avg_energy`, entries: sql<number>`entries` })
    .from(sql`(
      SELECT AVG(mood) AS avg_mood, AVG(energy) AS avg_energy, COUNT(mood) AS entries
      FROM journal WHERE date BETWEEN ${from} AND ${to}
    ) AS journal_avg`)
}

export function journalMoodsQuery(db: Db, from: string, to: string) {
  return db
    .select({ date: sql<string>`date`, mood: sql<number>`mood` })
    .from(sql`(SELECT date, mood FROM journal WHERE date BETWEEN ${from} AND ${to} AND mood IS NOT NULL) AS moods`)
}


/**
 * Nawyki ilościowe (dzienne i wybranych dni): suma wartości z dni „zrobione/częściowe”, liczba dni „wolne/pominięte”
 * i czy dziś jest wpis — per nawyk w [from, to], tylko dni należne od `start_date`. Zakres po indeksie `habit_logs(date)`.
 */
export function quantityTotalsQuery(db: Db, from: string, to: string, today: string) {
  return db
    .select({ habitId: sql<number>`habit_id`, total: sql<number>`total`, excl: sql<number>`excl`, todayLogged: sql<number>`today_logged` })
    .from(sql`(
      SELECT hl.habit_id AS habit_id,
             COALESCE(SUM(CASE WHEN hl.status IN ('done', 'partial') THEN hl.value ELSE 0 END), 0) AS total,
             COALESCE(SUM(CASE WHEN hl.status IN ('freeze', 'skipped') THEN 1 ELSE 0 END), 0) AS excl,
             COALESCE(SUM(CASE WHEN hl.date = ${today} THEN 1 ELSE 0 END), 0) AS today_logged
      FROM habit_logs hl JOIN habits h ON h.id = hl.habit_id
      WHERE hl.date BETWEEN ${from} AND ${to}
        AND h.type = 'quantity' AND h.archived_at IS NULL AND h.schedule_type <> 'per_week'
        AND hl.date >= h.start_date
        AND ((COALESCE(h.schedule_days, ${ALL_DAYS_MASK}) >> (${sql.raw(DAY_NO('hl.date'))} % 7)) & 1) = 1
      GROUP BY hl.habit_id
    ) AS quantity_totals`)
}
