import type { BatchItem } from 'drizzle-orm/batch'
import { Hono, type Context } from 'hono'
import { getDb } from '@/db/client'
import {
  deleteGoalQuery,
  activeHabitIdQuery,
  goalByIdQuery,
  goalOptionsQuery,
  goalRowQuery,
  goalsInPeriodQuery,
  goalTasksQuery,
  type GoalListRow,
  insertGoalQuery,
  setGoalStatusQuery,
  setProgressQuery,
  toGoalDto,
  updateGoalQuery,
} from '@/db/queries/goals'
import type { GoalRow } from '@/db/schema'
import { ERROR_CODES } from '@/shared/api-error'
import { nowIso, todayInWarsaw } from '@/shared/date'
import { GOALS_LIST_LIMIT, PARENT_PERIOD, parentStartFor, periodEnd, periodStartFor } from '@/shared/goals'
import {
  goalInputSchema,
  goalProgressSchema,
  goalsQuerySchema,
  goalStatusSchema,
  type GoalDto,
  type GoalInput,
  type GoalsResponse,
} from '@/shared/schemas/goals'
import type { AppEnv } from '../env'
import { AppError, parseJson, parseQuery } from '../middleware/errors'
import type { Db } from '@/db/client'

export const goalRoutes = new Hono<AppEnv>()

const notFoundGoal = () => new AppError(404, ERROR_CODES.NOT_FOUND, 'Nie znaleziono celu.')
const invalid = (message: string, field?: string) => new AppError(400, ERROR_CODES.VALIDATION_ERROR, message, field)

function idParam(c: Context): number {
  const id = Number(c.req.param('id'))
  if (!Number.isSafeInteger(id)) throw notFoundGoal()
  return id
}

/** Odczyty potrzebne do walidacji wejścia (cel, cel nadrzędny, nawyk) — jedno `db.batch()` zamiast kilku zapytań. */
async function readRefs(db: Db, input: GoalInput, existingId?: number) {
  const items: BatchItem<'sqlite'>[] = []
  const slot = (query: BatchItem<'sqlite'>): number => items.push(query) - 1
  const existingAt = existingId === undefined ? -1 : slot(goalRowQuery(db, existingId))
  const parentAt = input.parentId === null ? -1 : slot(goalRowQuery(db, input.parentId))
  const habitAt = input.source === 'habit' && input.habitId !== null ? slot(activeHabitIdQuery(db, input.habitId)) : -1
  const results: unknown[] = items.length > 0 ? await db.batch(items as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]) : []
  const rowsAt = <T>(index: number): T[] | undefined => (index < 0 ? undefined : (results[index] as T[]))
  return {
    existing: rowsAt<GoalRow>(existingAt)?.[0],
    parent: rowsAt<GoalRow>(parentAt)?.[0],
    habitRows: rowsAt<{ id: number }>(habitAt),
  }
}

type GoalRefs = Awaited<ReturnType<typeof readRefs>>

/** Cel nadrzędny: okres bezpośrednio wyżej, zawierający początek okresu celu. */
function assertParent(input: GoalInput, parent: GoalRefs['parent']): void {
  if (input.parentId === null) return
  const parentPeriod = PARENT_PERIOD[input.period]
  if (!parentPeriod) throw invalid('Cel miesięczny nie ma celu nadrzędnego.', 'parentId')
  if (!parent) throw invalid('Cel nadrzędny nie istnieje.', 'parentId')
  if (parent.period !== parentPeriod || parent.periodStart !== parentStartFor(input.period, input.periodStart)) {
    throw invalid('Cel nadrzędny musi pochodzić z okresu wyżej i obejmować ten okres.', 'parentId')
  }
}

function assertHabit(habitRows: GoalRefs['habitRows']): void {
  if (habitRows !== undefined && habitRows.length === 0) throw invalid('Wybrany nawyk nie istnieje albo jest zarchiwizowany.', 'habitId')
}

/** Cel z liczonym postępem; brak wiersza = 404. */
function goalOr404(rows: GoalListRow[]): GoalDto {
  const row = rows[0]
  if (!row) throw notFoundGoal()
  return toGoalDto(row)
}

async function loadGoal(db: Db, id: number): Promise<GoalDto> {
  return goalOr404(await goalByIdQuery(db, id))
}

goalRoutes.get('/', async (c) => {
  const { period, start: rawStart } = parseQuery(c, goalsQuerySchema)
  const start = periodStartFor(period, rawStart ?? todayInWarsaw())
  const parentPeriod = PARENT_PERIOD[period]
  const parentStart = parentStartFor(period, start)
  const db = getDb(c.env.DB)
  const own = goalsInPeriodQuery(db, period, start)
  let rows: GoalListRow[]
  let parentRows: GoalListRow[] = []
  if (parentPeriod && parentStart) {
    const [ownRows, parents] = await db.batch([own, goalsInPeriodQuery(db, parentPeriod, parentStart)])
    rows = ownRows
    parentRows = parents
  } else {
    rows = await own
  }
  const body: GoalsResponse = {
    period,
    start,
    end: periodEnd(period, start),
    items: rows.slice(0, GOALS_LIST_LIMIT).map(toGoalDto),
    parents: parentRows.slice(0, 5).map(toGoalDto),
    truncated: rows.length > GOALS_LIST_LIMIT,
  }
  return c.json(body)
})

goalRoutes.get('/options', async (c) => c.json({ items: await goalOptionsQuery(getDb(c.env.DB)) }))

goalRoutes.post('/', async (c) => {
  const input = await parseJson(c, goalInputSchema)
  const db = getDb(c.env.DB)
  const refs = await readRefs(db, input)
  assertParent(input, refs.parent)
  assertHabit(refs.habitRows)
  const [created] = await insertGoalQuery(db, input, nowIso())
  if (!created) throw new Error('insert failed')
  return c.json({ goal: await loadGoal(db, created.id) }, 201)
})

goalRoutes.get('/:id{[0-9]+}', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const [rows, tasks] = await db.batch([goalByIdQuery(db, id), goalTasksQuery(db, id)])
  const row = rows[0]
  if (!row) throw notFoundGoal()
  return c.json({ goal: toGoalDto(row), tasks })
})

goalRoutes.put('/:id{[0-9]+}', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const input = await parseJson(c, goalInputSchema)
  const { existing, parent, habitRows } = await readRefs(db, input, id)
  if (!existing) throw notFoundGoal()
  if (existing.period !== input.period || existing.periodStart !== input.periodStart) {
    throw invalid('Okresu celu nie można zmienić.', 'period')
  }
  assertParent(input, parent)
  assertHabit(habitRows)
  const [, rows] = await db.batch([updateGoalQuery(db, id, input, nowIso()), goalByIdQuery(db, id)])
  return c.json({ goal: goalOr404(rows) })
})

goalRoutes.patch('/:id{[0-9]+}/progress', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const { currentValue } = await parseJson(c, goalProgressSchema)
  // UPDATE rusza tylko cele `manual`; odczyt w tym samym batchu pokazuje stan po (lub bez) zapisu.
  const [, rows] = await db.batch([setProgressQuery(db, id, currentValue, nowIso()), goalByIdQuery(db, id)])
  const goal = goalOr404(rows)
  if (goal.source !== 'manual') throw invalid('Postęp tego celu jest liczony automatycznie.', 'currentValue')
  return c.json({ goal })
})

goalRoutes.patch('/:id{[0-9]+}/status', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const { status } = await parseJson(c, goalStatusSchema)
  const [, rows] = await db.batch([setGoalStatusQuery(db, id, status, nowIso()), goalByIdQuery(db, id)])
  return c.json({ goal: goalOr404(rows) })
})

goalRoutes.delete('/:id{[0-9]+}', async (c) => {
  const [deleted] = await deleteGoalQuery(getDb(c.env.DB), idParam(c))
  if (!deleted) throw notFoundGoal()
  return c.body(null, 204)
})
