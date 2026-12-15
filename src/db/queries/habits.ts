import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm'
import { ALL_DAYS_MASK, daysToMask, maskToDays } from '@/shared/habits'
import type { HabitDto, HabitInput, Schedule } from '@/shared/schemas/habits'
import type { Db } from '../client'
import { goals, habitLogs, habits, type HabitRow } from '../schema'

/** 7 zaznaczonych dni to po prostu „codziennie”. */
function normalizeSchedule(schedule: Schedule): Schedule {
  if (schedule.type === 'weekdays' && new Set(schedule.days).size === 7) return { type: 'daily' }
  return schedule
}

function scheduleColumns(schedule: Schedule): Pick<HabitRow, 'scheduleType' | 'scheduleDays' | 'perWeek'> {
  const s = normalizeSchedule(schedule)
  if (s.type === 'daily') return { scheduleType: 'daily', scheduleDays: ALL_DAYS_MASK, perWeek: null }
  if (s.type === 'weekdays') return { scheduleType: 'weekdays', scheduleDays: daysToMask(s.days), perWeek: null }
  return { scheduleType: 'per_week', scheduleDays: null, perWeek: s.times }
}

export function rowSchedule(row: Pick<HabitRow, 'scheduleType' | 'scheduleDays' | 'perWeek'>): Schedule {
  if (row.scheduleType === 'per_week') return { type: 'per_week', times: row.perWeek ?? 1 }
  if (row.scheduleType === 'weekdays') return { type: 'weekdays', days: maskToDays(row.scheduleDays ?? ALL_DAYS_MASK) }
  return { type: 'daily' }
}

export function toHabitDto(row: HabitRow): HabitDto {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    color: row.color,
    category: row.category,
    type: row.type,
    target: row.target,
    unit: row.unit,
    step: row.step,
    schedule: rowSchedule(row),
    reminderTime: row.reminderTime,
    sort: row.sort,
    startDate: row.startDate,
    archivedAt: row.archivedAt,
  }
}

function inputColumns(input: HabitInput) {
  const quantity = input.type === 'quantity'
  return {
    name: input.name,
    icon: input.icon,
    color: input.color,
    category: input.category,
    type: input.type,
    target: quantity ? input.target : null,
    unit: quantity ? input.unit : null,
    step: quantity ? input.step : null,
    reminderTime: input.reminderTime,
    ...scheduleColumns(input.schedule),
  }
}

export function activeHabitsQuery(db: Db) {
  return db.select().from(habits).where(isNull(habits.archivedAt)).orderBy(habits.sort, habits.id)
}

export function archivedHabitsQuery(db: Db) {
  return db
    .select({ id: habits.id, name: habits.name, icon: habits.icon, color: habits.color, archivedAt: habits.archivedAt })
    .from(habits)
    .where(isNotNull(habits.archivedAt))
    .orderBy(desc(habits.archivedAt))
    .limit(100)
}

export function habitByIdQuery(db: Db, id: number) {
  return db.select().from(habits).where(eq(habits.id, id)).limit(1)
}

export async function findHabit(db: Db, id: number): Promise<HabitRow | undefined> {
  const rows = await habitByIdQuery(db, id)
  return rows[0]
}

/** Liczba aktywnych nawyków i największy `sort` — jedno zapytanie po indeksie (archived_at, sort). */
export function activeStatsQuery(db: Db) {
  return db
    .select({ count: sql<number>`count(*)`, maxSort: sql<number>`coalesce(max(${habits.sort}), 0)` })
    .from(habits)
    .where(isNull(habits.archivedAt))
}

export function parseActiveStats(rows: { count: number; maxSort: number }[]): { count: number; maxSort: number } {
  return { count: Number(rows[0]?.count ?? 0), maxSort: Number(rows[0]?.maxSort ?? 0) }
}

export async function activeStats(db: Db): Promise<{ count: number; maxSort: number }> {
  return parseActiveStats(await activeStatsQuery(db))
}

export async function insertHabit(db: Db, input: HabitInput, sort: number, today: string, now: string): Promise<HabitRow> {
  const rows = await db
    .insert(habits)
    .values({ ...inputColumns(input), sort, startDate: today, createdAt: now, updatedAt: now })
    .returning()
  const row = rows[0]
  if (!row) throw new Error('insert failed')
  return row
}

/** Aktualizuje aktywny nawyk tego samego typu (typu nie wolno zmienić); inaczej UPDATE nic nie zmienia. */
export function updateHabitQuery(db: Db, id: number, input: HabitInput, now: string) {
  return db
    .update(habits)
    .set({ ...inputColumns(input), updatedAt: now })
    .where(and(eq(habits.id, id), isNull(habits.archivedAt), eq(habits.type, input.type)))
    .returning()
}

export async function archiveHabit(db: Db, id: number, now: string): Promise<HabitRow | undefined> {
  const rows = await db
    .update(habits)
    .set({ archivedAt: now, updatedAt: now })
    .where(and(eq(habits.id, id), isNull(habits.archivedAt)))
    .returning()
  return rows[0]
}

export async function restoreHabit(db: Db, id: number, sort: number, now: string): Promise<HabitRow | undefined> {
  const rows = await db
    .update(habits)
    .set({ archivedAt: null, sort, updatedAt: now })
    .where(and(eq(habits.id, id), isNotNull(habits.archivedAt)))
    .returning()
  return rows[0]
}

/**
 * Ustawia `sort` wg pozycji w tablicy. `ids` muszą być dokładnie zbiorem aktywnych nawyków —
 * inaczej nic się nie zmienia i zwraca `false`. Warunek i zapis to jedno atomowe zapytanie
 * (liczniki w `WHERE` liczone w tej samej instrukcji co UPDATE), więc nie ma okna na wyścig.
 */
export async function reorderHabits(db: Db, ids: number[]): Promise<boolean> {
  const n = ids.length
  const json = JSON.stringify(ids)
  const rows = await db.all<{ id: number }>(
    sql`UPDATE habits SET sort = (SELECT key FROM json_each(${json}) WHERE value = habits.id)
        WHERE archived_at IS NULL
          AND (SELECT COUNT(*) FROM habits WHERE archived_at IS NULL) = ${n}
          AND (SELECT COUNT(*) FROM habits WHERE archived_at IS NULL AND id IN (SELECT value FROM json_each(${json}))) = ${n}
        RETURNING id`,
  )
  return rows.length === n
}

/**
 * Trwałe usunięcie nawyku z historią wpisów — jedna transakcja: wpisy (jawnie, bez zależności od kaskady FK),
 * odpięcie celów (`goals.habit_id` → NULL) i sam nawyk. Zwraca usunięty wiersz (`[]` = nie istniał).
 */
export function deleteHabitQueries(db: Db, id: number) {
  return [
    db.delete(habitLogs).where(eq(habitLogs.habitId, id)),
    db.update(goals).set({ habitId: null }).where(eq(goals.habitId, id)),
    db.delete(habits).where(eq(habits.id, id)).returning({ id: habits.id }),
  ] as const
}
