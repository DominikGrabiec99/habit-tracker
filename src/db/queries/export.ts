import { NOTIFICATION_SETTINGS_KEY } from '@/shared/notifications'
import type { Db } from '../client'
import { dailyPlanItems, goals, habitLogs, habits, journal, milestones, projects, settings, tags, taskTags, tasks, weeklyReviews } from '../schema'
import { asc, eq, sql } from 'drizzle-orm'

/**
 * Zapytania eksportu (część `core` — wszystko poza historią nawyków, która idzie porcjami) — tylko tabele domenowe. Nie ma tu `sessions`, `passkeys`, `auth_challenges`, `push_*`,
 * `throttle`, a z `settings` wyłącznie ustawienia powiadomień (po kluczu): hash hasła, `webauthn_user_id`
 * i token .ics nigdy nie opuszczają bazy.
 */
export function exportQueries(db: Db) {
  return [
    db.select().from(habits),
    db.select().from(tasks),
    db.select().from(tags),
    db.select().from(taskTags),
    db.select().from(goals),
    db.select().from(dailyPlanItems),
    db.select().from(journal),
    db.select().from(weeklyReviews),
    db.select().from(projects),
    db.select().from(milestones),
    db.select({ value: settings.value }).from(settings).where(eq(settings.key, NOTIFICATION_SETTINGS_KEY)).limit(1),
  ] as const
}

/**
 * Porcja historii nawyków po kluczu głównym (habit_id, date), keyset zamiast OFFSET; `LIMIT + 1` wykrywa kolejną porcję.
 * `after` = [habitId, date] ostatniego wiersza poprzedniej porcji.
 */
export function habitLogsPageQuery(db: Db, after: readonly [number, string] | null, limit: number) {
  return db
    .select()
    .from(habitLogs)
    .where(after ? sql`(${habitLogs.habitId}, ${habitLogs.date}) > (${after[0]}, ${after[1]})` : undefined)
    .orderBy(asc(habitLogs.habitId), asc(habitLogs.date))
    .limit(limit + 1)
}
