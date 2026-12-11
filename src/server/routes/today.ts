import { Hono } from 'hono'
import { getDb } from '@/db/client'
import { activeLogsInRangeQuery } from '@/db/queries/habitLogs'
import { activeHabitsQuery, rowSchedule } from '@/db/queries/habits'
import { dailyStreaksQuery, parseStreakRows, streakWindowFrom } from '@/db/queries/streaks'
import { startOfWeek, todayInWarsaw, weekdayIndex } from '@/shared/date'
import type { TodayHabit, TodayResponse } from '@/shared/schemas/today'
import type { AppEnv } from '../env'

export const todayRoutes = new Hono<AppEnv>()

todayRoutes.get('/', async (c) => {
  const db = getDb(c.env.DB)
  const today = todayInWarsaw()
  const [habits, logs, streakRows] = await db.batch([
    activeHabitsQuery(db),
    activeLogsInRangeQuery(db, startOfWeek(today), today),
    dailyStreaksQuery(db, { habitId: null, from: streakWindowFrom(today), today, windowed: true }),
  ])
  const streaks = parseStreakRows(streakRows)
  const dow = weekdayIndex(today)
  const logsByHabit = new Map<number, typeof logs>()
  for (const l of logs) {
    const list = logsByHabit.get(l.habitId)
    if (list) list.push(l)
    else logsByHabit.set(l.habitId, [l])
  }
  const items: TodayHabit[] = []
  for (const h of habits) {
    const own = logsByHabit.get(h.id) ?? []
    const todayLog = own.find((l) => l.date === today) ?? null
    const weekDone = own.filter((l) => l.status === 'done' && l.date < today).length
    const perWeek = h.scheduleType === 'per_week'
    const due = perWeek ? weekDone < (h.perWeek ?? 1) : ((h.scheduleDays ?? 127) >> dow) & 1
    if (!due && !todayLog) continue
    items.push({
      id: h.id,
      name: h.name,
      icon: h.icon,
      color: h.color,
      type: h.type,
      target: h.target,
      unit: h.unit,
      step: h.step,
      schedule: rowSchedule(h),
      log: todayLog ? { status: todayLog.status, value: todayLog.value } : null,
      streakBefore: perWeek ? 0 : (streaks.get(h.id)?.streak_before ?? 0),
      streakCapped: !perWeek && (streaks.get(h.id)?.capped ?? 0) === 1,
      weekDone: perWeek ? weekDone : 0,
    })
  }
  const body: TodayResponse = { date: today, habits: { items } }
  return c.json(body)
})
