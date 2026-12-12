import { Hono } from 'hono'
import { getDb } from '@/db/client'
import { exportQueries } from '@/db/queries/export'
import { todayInWarsaw } from '@/shared/date'
import { parseNotificationSettings } from '@/shared/notifications'
import type { AppEnv } from '../env'

export const exportRoutes = new Hono<AppEnv>()

/** Eksport wszystkich danych domenowych do pliku JSON (jeden `db.batch()`). */
exportRoutes.get('/', async (c) => {
  const db = getDb(c.env.DB)
  const [habits, habitLogs, tasks, tags, taskTags, goals, dailyPlanItems, journal, weeklyReviews, projects, milestones, notifications] =
    await db.batch(exportQueries(db))
  const today = todayInWarsaw()
  const body = JSON.stringify({
    app: 'habit-tracker',
    version: 1,
    exportedAt: new Date().toISOString(),
    habits,
    habitLogs,
    tasks,
    tags,
    taskTags,
    goals,
    dailyPlanItems,
    journal,
    weeklyReviews,
    projects,
    milestones,
    settings: { notifications: parseNotificationSettings(notifications[0]?.value) },
  })
  return c.body(body, 200, {
    'content-type': 'application/json; charset=utf-8',
    'content-disposition': `attachment; filename="habit-tracker-${today}.json"`,
    'cache-control': 'no-store',
  })
})
