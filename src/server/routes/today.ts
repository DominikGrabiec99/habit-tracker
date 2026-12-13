import { Hono } from 'hono'
import { getDb } from '@/db/client'
import { dayGoalsQuery, toGoalDto } from '@/db/queries/goals'
import { journalEntryQuery } from '@/db/queries/journal'
import { planItemsQuery, toPlanItems } from '@/db/queries/plan'
import { activeLogsInRangeQuery } from '@/db/queries/habitLogs'
import { activeHabitsQuery, rowSchedule } from '@/db/queries/habits'
import { allTagsQuery } from '@/db/queries/tags'
import { compareTasks, overdueDoneQuery, overdueTodoQuery, toTaskDto, todayItemsQuery } from '@/db/queries/tasks'
import { parseProgressionCounts, progressionCountsQuery } from '@/db/queries/habitValues'
import { dailyStreaksQuery, parseStreakRows, streakWindowFrom } from '@/db/queries/streaks'
import { isHabitDueToday } from '@/shared/habits'
import { startOfWeek, todayInWarsaw, warsawDayStartUtc, weekdayIndex } from '@/shared/date'
import type { TodayHabit, TodayResponse } from '@/shared/schemas/today'
import type { AppEnv } from '../env'
import { progressionWindowFor, toProgression } from '../lib/habitValues'

export const todayRoutes = new Hono<AppEnv>()

todayRoutes.get('/', async (c) => {
  const db = getDb(c.env.DB)
  const today = todayInWarsaw()
  const [habits, logs, streakRows, todayTasks, overdueTodo, overdueDone, tags, dayGoals, planRows, journalRows] = await db.batch([
    activeHabitsQuery(db),
    activeLogsInRangeQuery(db, startOfWeek(today), today),
    dailyStreaksQuery(db, { habitId: null, from: streakWindowFrom(today), today, windowed: true }),
    todayItemsQuery(db, today),
    overdueTodoQuery(db, today),
    overdueDoneQuery(db, today, warsawDayStartUtc(today)),
    allTagsQuery(db),
    dayGoalsQuery(db, today),
    planItemsQuery(db, today),
    journalEntryQuery(db, today),
  ])
  const streaks = parseStreakRows(streakRows)
  // Propozycja podniesienia celu: jedno dodatkowe zapytanie, tylko gdy są nawyki ilościowe z pełnym oknem 7 dni.
  const windows = habits.flatMap((h) => progressionWindowFor(h, today) ?? [])
  const progression = windows.length > 0 ? parseProgressionCounts(await progressionCountsQuery(db, windows)) : new Map<number, number>()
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
    const due = isHabitDueToday(h, dow, weekDone)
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
      progression: toProgression(h, progression.get(h.id)),
    })
  }
  const overdue = [...overdueTodo, ...overdueDone].map(toTaskDto).sort(compareTasks)
  const body: TodayResponse = {
    date: today,
    habits: { items },
    tasks: { items: todayTasks.map(toTaskDto), overdue, tags },
    plan: { items: toPlanItems(planRows) },
    goals: { items: dayGoals.slice(0, 50).map(toGoalDto) },
    journal: journalRows[0] ?? null,
  }
  return c.json(body)
})
