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
import { ERROR_CODES } from '@/shared/api-error'
import { addDays, diffDays, isValidDay, startOfWeek, todayInWarsaw, warsawDayStartUtc, weekdayIndex } from '@/shared/date'
import { TODAY_RANGE_DAYS, todayQuerySchema, type TodayHabit, type TodayResponse } from '@/shared/schemas/today'
import type { AppEnv } from '../env'
import { progressionWindowFor, toProgression } from '../lib/habitValues'
import { AppError, parseQuery } from '../middleware/errors'

/** Data wcześniejsza niż każdy dzień zadania: zapytania o zaległe zwracają wtedy zero wierszy (stały kształt batcha). */
const NO_OVERDUE_BEFORE = '0000-01-01'

export const todayRoutes = new Hono<AppEnv>()

todayRoutes.get('/', async (c) => {
  const db = getDb(c.env.DB)
  const today = todayInWarsaw()
  const date = parseQuery(c, todayQuerySchema).date ?? today
  if (!isValidDay(date) || Math.abs(diffDays(today, date)) > TODAY_RANGE_DAYS) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, `Wybierz dzień z zakresu ${TODAY_RANGE_DAYS} dni od dziś.`, 'date')
  }
  const isToday = date === today
  const weekStart = startOfWeek(date)
  // Seria „przed dniem” liczona do wybranego dnia (przyszłość: do dziś — brak danych dalej).
  const streakDay = date < today ? date : today
  const overdueBefore = isToday ? today : NO_OVERDUE_BEFORE
  const [habits, logs, streakRows, dayTasks, overdueTodo, overdueDone, tags, dayGoals, planRows, journalRows] = await db.batch([
    activeHabitsQuery(db),
    activeLogsInRangeQuery(db, weekStart, addDays(weekStart, 6)),
    dailyStreaksQuery(db, { habitId: null, from: streakWindowFrom(streakDay), today: streakDay, windowed: true }),
    todayItemsQuery(db, date),
    overdueTodoQuery(db, overdueBefore),
    overdueDoneQuery(db, overdueBefore, warsawDayStartUtc(today)),
    allTagsQuery(db),
    dayGoalsQuery(db, date),
    planItemsQuery(db, date),
    journalEntryQuery(db, date),
  ])
  const streaks = parseStreakRows(streakRows)
  // Propozycja podniesienia celu: tylko dla dziś; jedno dodatkowe zapytanie, gdy są nawyki ilościowe z pełnym oknem 7 dni.
  const windows = isToday ? habits.flatMap((h) => progressionWindowFor(h, today) ?? []) : []
  const progression = windows.length > 0 ? parseProgressionCounts(await progressionCountsQuery(db, windows)) : new Map<number, number>()
  const dow = weekdayIndex(date)
  const logsByHabit = new Map<number, typeof logs>()
  for (const l of logs) {
    const list = logsByHabit.get(l.habitId)
    if (list) list.push(l)
    else logsByHabit.set(l.habitId, [l])
  }
  const items: TodayHabit[] = []
  for (const h of habits) {
    const own = logsByHabit.get(h.id) ?? []
    const dayLog = own.find((l) => l.date === date) ?? null
    const weekDone = own.filter((l) => l.status === 'done' && l.date !== date).length
    const perWeek = h.scheduleType === 'per_week'
    const due = isHabitDueToday(h, dow, weekDone)
    if (!due && !dayLog) continue
    // Przeszły dzień sprzed startu nawyku (bez wpisu) — nawyk jeszcze nie istniał.
    if (!isToday && date < h.startDate && !dayLog) continue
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
      log: dayLog ? { status: dayLog.status, value: dayLog.value } : null,
      streakBefore: perWeek ? 0 : (streaks.get(h.id)?.streak_before ?? 0),
      streakCapped: !perWeek && (streaks.get(h.id)?.capped ?? 0) === 1,
      weekDone: perWeek ? weekDone : 0,
      progression: toProgression(h, progression.get(h.id)),
    })
  }
  const overdue = [...overdueTodo, ...overdueDone].map(toTaskDto).sort(compareTasks)
  const body: TodayResponse = {
    date,
    habits: { items },
    tasks: { items: dayTasks.map(toTaskDto), overdue, tags },
    plan: { items: toPlanItems(planRows) },
    goals: { items: dayGoals.slice(0, 50).map(toGoalDto) },
    journal: journalRows[0] ?? null,
  }
  return c.json(body)
})
