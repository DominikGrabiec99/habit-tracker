import { Hono, type Context } from 'hono'
import { getDb } from '@/db/client'
import { calendarHabitsQuery, calendarTasksQuery, icsTasksQuery } from '@/db/queries/calendar'
import { getSettings } from '@/db/queries/settings'
import { allTagsQuery } from '@/db/queries/tags'
import { toTaskDto } from '@/db/queries/tasks'
import { addDays, diffDays, todayInWarsaw } from '@/shared/date'
import { ALL_DAYS_MASK } from '@/shared/habits'
import { ERROR_CODES } from '@/shared/api-error'
import {
  CALENDAR_HABITS_MAX_DAYS,
  CALENDAR_TASK_LIMIT,
  calendarQuerySchema,
  type CalendarResponse,
} from '@/shared/schemas/calendar'
import type { AppEnv } from '../env'
import { safeStringEqual } from '../lib/crypto'
import { buildIcs, ICS_MAX_EVENTS, type IcsTask } from '../lib/ics'
import { AppError, parseQuery } from '../middleware/errors'

export const ICS_TOKEN_KEY = 'ics_token'
/** Zakres subskrypcji: dziś − 30 … dziś + 180 dni. */
export const ICS_DAYS_BACK = 30
export const ICS_DAYS_AHEAD = 180

export const calendarRoutes = new Hono<AppEnv>()

calendarRoutes.get('/', async (c) => {
  const { from, to } = parseQuery(c, calendarQuerySchema)
  const db = getDb(c.env.DB)
  const withHabits = diffDays(from, to) + 1 <= CALENDAR_HABITS_MAX_DAYS
  const [rows, tags, habits] = await db.batch([
    calendarTasksQuery(db, from, to),
    allTagsQuery(db),
    // Gdy nawyki nie są potrzebne (zakres > 7 dni), zapytanie ma limit 0 — batch zachowuje stały kształt.
    calendarHabitsQuery(db, withHabits ? 100 : 0),
  ])
  const body: CalendarResponse = {
    from,
    to,
    today: todayInWarsaw(),
    items: rows.slice(0, CALENDAR_TASK_LIMIT).map(toTaskDto),
    tags,
    habits: habits.map((h) => ({ id: h.id, name: h.name, icon: h.icon, color: h.color, days: h.scheduleDays ?? ALL_DAYS_MASK, startDate: h.startDate })),
    truncated: rows.length > CALENDAR_TASK_LIMIT,
  }
  return c.json(body)
})

/** Publiczna subskrypcja .ics — dostęp tylko z poprawnym tokenem (404 przy braku / błędnym, nie zdradzamy powodu). */
export async function icsFeedHandler(c: Context<AppEnv>): Promise<Response> {
  const notFound = () => new AppError(404, ERROR_CODES.NOT_FOUND, 'Nie znaleziono.')
  const token = c.req.query('token')
  if (!token || token.length > 200) throw notFound()
  const db = getDb(c.env.DB)
  const stored = (await getSettings(db, [ICS_TOKEN_KEY]))[ICS_TOKEN_KEY]
  if (!stored || !(await safeStringEqual(token, stored))) throw notFound()

  const today = todayInWarsaw()
  const rows = await icsTasksQuery(db, addDays(today, -ICS_DAYS_BACK), addDays(today, ICS_DAYS_AHEAD), ICS_MAX_EVENTS)
  const events: IcsTask[] = []
  for (const r of rows) if (r.date) events.push({ ...r, date: r.date })
  return new Response(buildIcs(events), {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'cache-control': 'private, no-cache',
      'content-disposition': 'inline; filename="habit-tracker.ics"',
    },
  })
}
