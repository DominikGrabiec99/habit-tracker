import { and, between, eq, sql } from 'drizzle-orm'
import type { LogStatus } from '@/shared/habits'
import type { LogDto } from '@/shared/schemas/habits'
import type { Db } from '../client'
import { habitLogs, habits, type HabitLogRow } from '../schema'

export function toLogDto(row: Pick<HabitLogRow, 'date' | 'status' | 'value'>): LogDto {
  return { date: row.date, status: row.status, value: row.value }
}

export function upsertLogQuery(db: Db, habitId: number, date: string, status: LogStatus, value: number, now: string) {
  return db
    .insert(habitLogs)
    .values({ habitId, date, status, value, updatedAt: now })
    .onConflictDoUpdate({ target: [habitLogs.habitId, habitLogs.date], set: { status, value, updatedAt: now } })
}

export function deleteLogQuery(db: Db, habitId: number, date: string) {
  return db.delete(habitLogs).where(and(eq(habitLogs.habitId, habitId), eq(habitLogs.date, date)))
}

/** Wpis sprzed `start_date` obniża `start_date` (tylko gdy faktycznie jest późniejszy). */
export function lowerStartDateQuery(db: Db, habitId: number, date: string, now: string) {
  return db
    .update(habits)
    .set({ startDate: date, updatedAt: now })
    .where(and(eq(habits.id, habitId), sql`${habits.startDate} > ${date}`))
}

/** Logi jednego nawyku w zakresie dat (PK habit_id, date). */
export function logsInRangeQuery(db: Db, habitId: number, from: string, to: string) {
  return db
    .select({ date: habitLogs.date, status: habitLogs.status, value: habitLogs.value })
    .from(habitLogs)
    .where(and(eq(habitLogs.habitId, habitId), between(habitLogs.date, from, to)))
    .orderBy(habitLogs.date)
}

/** Logi wszystkich aktywnych nawyków w zakresie dat (indeks po `date`, ograniczone do ≤ 7 dni). */
export function activeLogsInRangeQuery(db: Db, from: string, to: string) {
  return db
    .select({ habitId: habitLogs.habitId, date: habitLogs.date, status: habitLogs.status, value: habitLogs.value })
    .from(habitLogs)
    .innerJoin(habits, eq(habits.id, habitLogs.habitId))
    .where(and(between(habitLogs.date, from, to), sql`${habits.archivedAt} IS NULL`))
    .orderBy(habitLogs.habitId, habitLogs.date)
}
