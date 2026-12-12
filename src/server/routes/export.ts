import { Hono } from 'hono'
import { getDb } from '@/db/client'
import { exportQueries, habitLogsPageQuery } from '@/db/queries/export'
import { EXPORT_LOG_PAGE_SIZE, exportPartQuerySchema } from '@/shared/schemas/export'
import { parseNotificationSettings } from '@/shared/notifications'
import type { AppEnv } from '../env'
import { parseQuery } from '../middleware/errors'

export const exportRoutes = new Hono<AppEnv>()

/**
 * Eksport danych porcjami (klient składa plik JSON) — jedna odpowiedź z całą historią (3 lata × 30 nawyków
 * ≈ 33 tys. wpisów, ≈ 3,3 MB) zbliżałaby się do limitu 10 ms CPU.
 * `?part=core` — wszystkie tabele domenowe poza historią nawyków (jeden `db.batch()`),
 * `?part=habitLogs[&after=<habitId>:<data>]` — kolejna porcja historii (`next` = kursor albo null).
 */
exportRoutes.get('/', async (c) => {
  const query = parseQuery(c, exportPartQuerySchema)
  const db = getDb(c.env.DB)
  c.header('cache-control', 'no-store')
  if (query.part === 'habitLogs') {
    const [habitId = '', date = ''] = query.after?.split(':') ?? []
    const rows = await habitLogsPageQuery(db, query.after ? [Number(habitId), date] : null, EXPORT_LOG_PAGE_SIZE)
    const items = rows.slice(0, EXPORT_LOG_PAGE_SIZE)
    const last = items[items.length - 1]
    return c.json({ items, next: rows.length > EXPORT_LOG_PAGE_SIZE && last ? `${last.habitId}:${last.date}` : null })
  }
  const [habits, tasks, tags, taskTags, goals, dailyPlanItems, journal, weeklyReviews, projects, milestones, notifications] = await db.batch(
    exportQueries(db),
  )
  return c.json({
    habits,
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
})
