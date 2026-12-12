import { and, asc, eq, gte, inArray, isNull, lte, ne, sql } from 'drizzle-orm'
import { CALENDAR_TASK_LIMIT } from '@/shared/schemas/calendar'
import type { Db } from '../client'
import { habits, tasks } from '../schema'
import { taskListSelect } from './tasks'

/**
 * Zadania główne z datą w zakresie (todo i done). `status IN` + `+parent_id` pozwalają użyć indeksu (status, date).
 * `CALENDAR_TASK_LIMIT + 1` wierszy — żeby wykryć obcięcie.
 */
export function calendarTasksQuery(db: Db, from: string, to: string) {
  return taskListSelect(db)
    .where(and(inArray(tasks.status, ['todo', 'done']), gte(tasks.date, from), lte(tasks.date, to), sql`+${tasks.parentId} IS NULL`))
    .orderBy(asc(tasks.date), sql`${tasks.startTime} IS NULL`, asc(tasks.startTime), asc(tasks.sort), asc(tasks.id))
    .limit(CALENDAR_TASK_LIMIT + 1)
}

/** Aktywne nawyki z harmonogramem dziennym / wybranych dni (bez „X razy w tygodniu” — nie mają dnia). Indeks (archived_at, sort). */
export function calendarHabitsQuery(db: Db, limit = 100) {
  return db
    .select({
      id: habits.id,
      name: habits.name,
      icon: habits.icon,
      color: habits.color,
      scheduleDays: habits.scheduleDays,
      startDate: habits.startDate,
    })
    .from(habits)
    .where(and(isNull(habits.archivedAt), ne(habits.scheduleType, 'per_week')))
    .orderBy(asc(habits.sort), asc(habits.id))
    .limit(limit)
}

/** Zadania do pliku .ics: zakres dat, bez podzadań, limit zdarzeń. */
export function icsTasksQuery(db: Db, from: string, to: string, limit: number) {
  return db
    .select({
      id: tasks.id,
      title: tasks.title,
      notes: tasks.notes,
      date: tasks.date,
      startTime: tasks.startTime,
      durationMin: tasks.durationMin,
      status: tasks.status,
      updatedAt: tasks.updatedAt,
    })
    .from(tasks)
    .where(and(inArray(tasks.status, ['todo', 'done']), gte(tasks.date, from), lte(tasks.date, to), sql`+${tasks.parentId} IS NULL`))
    .orderBy(asc(tasks.date), asc(tasks.startTime), asc(tasks.id))
    .limit(limit)
}

export function scheduleTaskQuery(db: Db, id: number, date: string, startTime: string | null, now: string) {
  return db
    .update(tasks)
    .set({ date, startTime, ...(startTime === null ? { durationMin: null } : {}), updatedAt: now })
    .where(and(eq(tasks.id, id), isNull(tasks.parentId)))
    .returning({ id: tasks.id })
}
