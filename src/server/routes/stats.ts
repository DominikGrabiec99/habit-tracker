import { Hono } from 'hono'
import { getDb } from '@/db/client'
import {
  journalAveragesQuery,
  journalMoodsQuery,
  loggedOnQuery,
  perDayLogsQuery,
  perWeekLogsQuery,
  quantityTotalsQuery,
  statsHabitsQuery,
  tasksDoneQuery,
  tasksOpenQuery,
} from '@/db/queries/stats'
import { dailyStreaksQuery, weeklyStreaksQuery } from '@/db/queries/streaks'
import { addDays, todayInWarsaw, warsawDayStartUtc } from '@/shared/date'
import { statsQuerySchema, type StatsResponse } from '@/shared/schemas/stats'
import { effectiveEnd, shiftStatsPeriod, statsPeriod, STATS_STREAK_DAYS } from '@/shared/stats'
import type { AppEnv } from '../env'
import { parseQuery } from '../middleware/errors'
import { buildStats, perWeekLogRange } from '../lib/stats'

export const statsRoutes = new Hono<AppEnv>()

/** Agregaty w SQL (jeden `db.batch()`, 11 zapytań, wszystkie po PK/indeksach); mianowniki = arytmetyka dni należnych. */
statsRoutes.get('/', async (c) => {
  const { range, date } = parseQuery(c, statsQuerySchema)
  const today = todayInWarsaw()
  const period = statsPeriod(range, date ?? today)
  const prev = shiftStatsPeriod(range, period.from, -1)
  const end = effectiveEnd(period, today)
  const weeks = perWeekLogRange(prev, period, today)
  const db = getDb(c.env.DB)
  const streakScope = { habitId: null, from: addDays(today, -STATS_STREAK_DAYS), today }
  const years = [...new Set([Number(period.from.slice(0, 4)), Number(period.to.slice(0, 4))])]
  const [habits, perDay, perWeek, logged, dailyStreaks, weeklyStreaks, tasks, openTasks, journal, moods, quantity] = await db.batch([
    statsHabitsQuery(db),
    perDayLogsQuery(db, prev.from, end),
    perWeekLogsQuery(db, weeks.from, weeks.to),
    loggedOnQuery(db, today),
    dailyStreaksQuery(db, streakScope),
    weeklyStreaksQuery(db, streakScope),
    tasksDoneQuery(db, warsawDayStartUtc(period.from), warsawDayStartUtc(addDays(period.to, 1)), years),
    tasksOpenQuery(db, period.from, period.to),
    journalAveragesQuery(db, period.from, period.to),
    journalMoodsQuery(db, period.from, period.to),
    quantityTotalsQuery(db, period.from, end, today),
  ])
  const habitById = new Map(habits.map((h) => [h.id, h]))
  const streaks = [
    ...dailyStreaks.map((r) => ({ habitId: r.habit_id, unit: 'days' as const, length: r.longest })),
    ...weeklyStreaks.map((r) => ({ habitId: r.habit_id, unit: 'weeks' as const, length: r.longest })),
  ].filter((s) => habitById.has(s.habitId))
  const t = tasks[0]
  const j = journal[0]
  const body: StatsResponse = buildStats({
    range,
    period,
    prev,
    today,
    habits,
    perDay,
    perWeek,
    loggedToday: logged.map((l) => l.habitId),
    quantityTotals: quantity,
    streaks,
    tasks: { done: Number(t?.done ?? 0), onTime: Number(t?.onTime ?? 0), late: Number(t?.late ?? 0), open: Number(openTasks[0]?.open ?? 0) },
    journal: { avgMood: j?.avgMood ?? null, avgEnergy: j?.avgEnergy ?? null, entries: Number(j?.entries ?? 0) },
    moods,
  })
  return c.json(body)
})
