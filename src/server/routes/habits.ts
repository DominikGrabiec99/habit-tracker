import { Hono, type Context } from 'hono'
import { getDb } from '@/db/client'
import { activeLogsInRangeQuery, deleteLogQuery, logsInRangeQuery, lowerStartDateQuery, toLogDto, upsertLogQuery } from '@/db/queries/habitLogs'
import {
  activeHabitsQuery,
  activeStats,
  activeStatsQuery,
  archiveHabit,
  archivedHabitsQuery,
  deleteHabitQueries,
  findHabit,
  habitByIdQuery,
  insertHabit,
  parseActiveStats,
  reorderHabits,
  restoreHabit,
  toHabitDto,
  updateHabitQuery,
} from '@/db/queries/habits'
import {
  dailyCompletionQuery,
  dailyCompletionRate,
  dailyStreaksQuery,
  parseStreakRows,
  streakWindowFrom,
  weeklyCompletionQuery,
  weeklyCompletionRate,
  weeklyStreaksQuery,
} from '@/db/queries/streaks'
import { parseProgressionCounts, progressionCountsQuery, valuesTotalsQuery, weeklyValuesQuery } from '@/db/queries/habitValues'
import type { HabitRow } from '@/db/schema'
import { ERROR_CODES } from '@/shared/api-error'
import { addDays, isValidDay, nowIso, startOfWeek, todayInWarsaw } from '@/shared/date'
import { valuesPeriods } from '@/shared/habitValues'
import { ALL_DAYS_MASK, heatmapFrom, LOG_BACKFILL_DAYS, MAX_ACTIVE_HABITS, round3 } from '@/shared/habits'
import {
  habitInputSchema,
  habitLogInputSchema,
  habitValuesQuerySchema,
  reorderSchema,
  type HabitDetailResponse,
  type HabitsListResponse,
  type LogDto,
} from '@/shared/schemas/habits'
import type { AppEnv } from '../env'
import { AppError, parseJson, parseQuery } from '../middleware/errors'
import { buildHabitValues, progressionWindowFor, toProgression } from '../lib/habitValues'

export const habitRoutes = new Hono<AppEnv>()

const notFoundHabit = () => new AppError(404, ERROR_CODES.NOT_FOUND, 'Nie znaleziono nawyku.')

function idParam(c: Context): number {
  const id = Number(c.req.param('id'))
  if (!Number.isSafeInteger(id)) throw notFoundHabit()
  return id
}

habitRoutes.get('/', async (c) => {
  const db = getDb(c.env.DB)
  const today = todayInWarsaw()
  const weekStart = startOfWeek(today)
  const [active, archived, logs, streakRows] = await db.batch([
    activeHabitsQuery(db),
    archivedHabitsQuery(db),
    activeLogsInRangeQuery(db, weekStart, today),
    dailyStreaksQuery(db, { habitId: null, from: streakWindowFrom(today), today, windowed: true }),
  ])
  const streaks = parseStreakRows(streakRows)
  const logsByHabit = new Map<number, LogDto[]>()
  for (const l of logs) {
    const list = logsByHabit.get(l.habitId) ?? []
    list.push(toLogDto(l))
    logsByHabit.set(l.habitId, list)
  }
  const body: HabitsListResponse = {
    active: active.map((row) => {
      const weekLogs = logsByHabit.get(row.id) ?? []
      return {
        ...toHabitDto(row),
        weekLogs,
        currentStreak: row.scheduleType === 'per_week' ? 0 : (streaks.get(row.id)?.current ?? 0),
        currentStreakCapped: row.scheduleType !== 'per_week' && (streaks.get(row.id)?.capped ?? 0) === 1,
        weekDone: weekLogs.filter((l) => l.status === 'done').length,
      }
    }),
    archived: archived.flatMap((a) => (a.archivedAt ? [{ ...a, archivedAt: a.archivedAt }] : [])),
    week: { start: weekStart, end: addDays(weekStart, 6), today },
  }
  return c.json(body)
})

habitRoutes.put('/order', async (c) => {
  const { ids } = await parseJson(c, reorderSchema)
  const ok = await reorderHabits(getDb(c.env.DB), ids)
  if (!ok) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Lista nawyków jest nieaktualna. Odśwież i spróbuj ponownie.', 'ids')
  }
  return c.body(null, 204)
})

habitRoutes.post('/', async (c) => {
  const input = await parseJson(c, habitInputSchema)
  const db = getDb(c.env.DB)
  const { count, maxSort } = await activeStats(db)
  if (count >= MAX_ACTIVE_HABITS) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, `Możesz mieć najwyżej ${MAX_ACTIVE_HABITS} aktywnych nawyków.`)
  }
  const row = await insertHabit(db, input, maxSort + 1, todayInWarsaw(), nowIso())
  return c.json({ habit: toHabitDto(row) }, 201)
})

habitRoutes.get('/:id{[0-9]+}', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const row = await findHabit(db, id)
  if (!row) throw notFoundHabit()
  const today = todayInWarsaw()
  const from = heatmapFrom(today)
  const perWeek = row.scheduleType === 'per_week'
  const scope = { habitId: id, from: '2000-01-01', today }
  const window = progressionWindowFor(row, today)
  const [logs, streakRows, completionRows, progressionRows] = await db.batch([
    logsInRangeQuery(db, id, from, today),
    perWeek ? weeklyStreaksQuery(db, scope) : dailyStreaksQuery(db, scope),
    perWeek ? weeklyCompletionQuery(db, id, from, today) : dailyCompletionQuery(db, id, row.scheduleDays ?? ALL_DAYS_MASK, from, today),
    progressionCountsQuery(db, window ? [window] : []),
  ])
  const streak = parseStreakRows(streakRows).get(id)
  const completionRate = perWeek
    ? weeklyCompletionRate(completionRows, row.startDate, row.perWeek ?? 1, today)
    : dailyCompletionRate(completionRows, row.startDate, row.scheduleDays ?? ALL_DAYS_MASK, today)
  const body: HabitDetailResponse = {
    habit: toHabitDto(row),
    progression: toProgression(row, parseProgressionCounts(progressionRows).get(id)),
    stats: {
      unit: perWeek ? 'weeks' : 'days',
      currentStreak: streak?.current ?? 0,
      longestStreak: streak?.longest ?? 0,
      completionRate,
    },
    heatmap: { from, to: today, today, logs: logs.map(toLogDto) },
  }
  return c.json(body)
})

/** Wartości nawyku ilościowego w czasie: punkty wykresu, średnia, % dni z celem, zmiana vs poprzedni okres (jeden `db.batch()`). */
habitRoutes.get('/:id{[0-9]+}/values', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const { range } = parseQuery(c, habitValuesQuerySchema)
  const row = await findHabit(db, id)
  if (!row) throw notFoundHabit()
  if (row.type !== 'quantity') throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Ten nawyk nie ma wartości liczbowych.')
  const today = todayInWarsaw()
  const mask = row.scheduleDays ?? ALL_DAYS_MASK
  const { cur, prev } = valuesPeriods(range, today)
  // Nieużywany w danym zakresie odczyt dostaje pusty przedział (zero wierszy), by batch miał stały kształt.
  const none = { from: today, to: addDays(today, -1) }
  const [totals, logs, weekly] = await db.batch([
    valuesTotalsQuery(db, id, row.startDate, mask, cur, prev),
    logsInRangeQuery(db, id, ...(range === '30d' ? ([cur.from, today] as const) : ([none.from, none.to] as const))),
    weeklyValuesQuery(db, id, row.startDate, mask, range === '12w' ? cur : none),
  ])
  return c.json(
    buildHabitValues({ range, today, startDate: row.startDate, mask, target: row.target, unit: row.unit, totals: totals[0], logs, weekly }),
  )
})

habitRoutes.put('/:id{[0-9]+}', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const input = await parseJson(c, habitInputSchema)
  // Jeden batch: UPDATE (tylko aktywny nawyk tego samego typu) + odczyt do rozróżnienia 404 od zmiany typu.
  const [updated, found] = await db.batch([updateHabitQuery(db, id, input, nowIso()), habitByIdQuery(db, id)])
  const [row] = updated
  if (row) return c.json({ habit: toHabitDto(row) })
  const existing = found[0]
  if (!existing || existing.archivedAt) throw notFoundHabit()
  throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Nie można zmienić typu nawyku.', 'type')
})

habitRoutes.delete('/:id{[0-9]+}', async (c) => {
  const db = getDb(c.env.DB)
  const [, , deleted] = await db.batch(deleteHabitQueries(db, idParam(c)))
  if (deleted.length === 0) throw notFoundHabit()
  return c.body(null, 204)
})

habitRoutes.post('/:id{[0-9]+}/archive', async (c) => {
  const row = await archiveHabit(getDb(c.env.DB), idParam(c), nowIso())
  if (!row) throw notFoundHabit()
  return c.json({ habit: toHabitDto(row) })
})

habitRoutes.post('/:id{[0-9]+}/restore', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const [found, statsRows] = await db.batch([habitByIdQuery(db, id), activeStatsQuery(db)])
  const existing = found[0]
  if (!existing) throw notFoundHabit()
  if (!existing.archivedAt) throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Nawyk nie jest zarchiwizowany.')
  const { count, maxSort } = parseActiveStats(statsRows)
  if (count >= MAX_ACTIVE_HABITS) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, `Możesz mieć najwyżej ${MAX_ACTIVE_HABITS} aktywnych nawyków.`)
  }
  const row = await restoreHabit(db, id, maxSort + 1, nowIso())
  if (!row) throw notFoundHabit()
  return c.json({ habit: toHabitDto(row) })
})

/** Data wpisu: prawdziwy dzień z zakresu [dziś − 7, dziś]. */
function logDate(c: Context, today: string): string {
  const date = c.req.param('date') ?? ''
  if (!isValidDay(date)) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Podaj poprawną datę.', 'date')
  }
  if (date > today || date < addDays(today, -LOG_BACKFILL_DAYS)) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, `Wpis można zmienić tylko dla ostatnich ${LOG_BACKFILL_DAYS} dni.`, 'date')
  }
  return date
}

async function activeHabitOr404(c: Context<AppEnv>, id: number): Promise<HabitRow> {
  const row = await findHabit(getDb(c.env.DB), id)
  if (!row || row.archivedAt) throw notFoundHabit()
  return row
}

habitRoutes.put('/:id{[0-9]+}/logs/:date', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const today = todayInWarsaw()
  const date = logDate(c, today)
  const input = await parseJson(c, habitLogInputSchema)
  const habit = await activeHabitOr404(c, id)
  const now = nowIso()

  let status: LogDto['status']
  let value: number
  if ('value' in input) {
    if (habit.type !== 'quantity' || habit.target === null) {
      throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Ten nawyk nie przyjmuje wartości.', 'value')
    }
    value = round3(input.value)
    if (value === 0) {
      await deleteLogQuery(db, id, date)
      return c.body(null, 204)
    }
    status = value >= habit.target ? 'done' : 'partial'
  } else if (input.status === 'done') {
    status = 'done'
    value = habit.type === 'quantity' ? (habit.target ?? 1) : 1
  } else {
    status = input.status
    value = 0
  }

  await db.batch([upsertLogQuery(db, id, date, status, value, now), lowerStartDateQuery(db, id, date, now)])
  return c.json({ log: { date, status, value } })
})

habitRoutes.delete('/:id{[0-9]+}/logs/:date', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const date = logDate(c, todayInWarsaw())
  await activeHabitOr404(c, id)
  await deleteLogQuery(db, id, date)
  return c.body(null, 204)
})
