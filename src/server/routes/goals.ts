import { and, eq, isNull } from 'drizzle-orm'
import { Hono, type Context } from 'hono'
import { getDb } from '@/db/client'
import {
  deleteGoalQuery,
  findGoal,
  goalByIdQuery,
  goalOptionsQuery,
  goalsInPeriodQuery,
  goalTasksQuery,
  type GoalListRow,
  insertGoalQuery,
  setGoalStatusQuery,
  setProgressQuery,
  toGoalDto,
  updateGoalQuery,
} from '@/db/queries/goals'
import { goals, habits } from '@/db/schema'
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

/** Cel nadrzędny: okres bezpośrednio wyżej, zawierający początek okresu celu. */
async function assertParent(db: Db, input: GoalInput): Promise<void> {
  if (input.parentId === null) return
  const parentPeriod = PARENT_PERIOD[input.period]
  if (!parentPeriod) throw invalid('Cel miesięczny nie ma celu nadrzędnego.', 'parentId')
  const parent = await findGoal(db, input.parentId)
  if (!parent) throw invalid('Cel nadrzędny nie istnieje.', 'parentId')
  if (parent.period !== parentPeriod || parent.periodStart !== parentStartFor(input.period, input.periodStart)) {
    throw invalid('Cel nadrzędny musi pochodzić z okresu wyżej i obejmować ten okres.', 'parentId')
  }
}

async function assertHabit(db: Db, input: GoalInput): Promise<void> {
  if (input.source !== 'habit' || input.habitId === null) return
  const rows = await db
    .select({ id: habits.id })
    .from(habits)
    .where(and(eq(habits.id, input.habitId), isNull(habits.archivedAt)))
    .limit(1)
  if (rows.length === 0) throw invalid('Wybrany nawyk nie istnieje albo jest zarchiwizowany.', 'habitId')
}

async function loadGoal(db: Db, id: number): Promise<GoalDto> {
  const rows = await goalByIdQuery(db, id)
  const row = rows[0]
  if (!row) throw notFoundGoal()
  return toGoalDto(row)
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
  await assertParent(db, input)
  await assertHabit(db, input)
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
  const existing = await findGoal(db, id)
  if (!existing) throw notFoundGoal()
  if (existing.period !== input.period || existing.periodStart !== input.periodStart) {
    throw invalid('Okresu celu nie można zmienić.', 'period')
  }
  await assertParent(db, input)
  await assertHabit(db, input)
  await updateGoalQuery(db, id, input, nowIso())
  return c.json({ goal: await loadGoal(db, id) })
})

goalRoutes.patch('/:id{[0-9]+}/progress', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const { currentValue } = await parseJson(c, goalProgressSchema)
  const existing = await findGoal(db, id)
  if (!existing) throw notFoundGoal()
  if (existing.source !== 'manual') throw invalid('Postęp tego celu jest liczony automatycznie.', 'currentValue')
  await setProgressQuery(db, id, currentValue, nowIso())
  return c.json({ goal: await loadGoal(db, id) })
})

goalRoutes.patch('/:id{[0-9]+}/status', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const { status } = await parseJson(c, goalStatusSchema)
  const [updated] = await setGoalStatusQuery(db, id, status, nowIso()).returning({ id: goals.id })
  if (!updated) throw notFoundGoal()
  return c.json({ goal: await loadGoal(db, id) })
})

goalRoutes.delete('/:id{[0-9]+}', async (c) => {
  const [deleted] = await deleteGoalQuery(getDb(c.env.DB), idParam(c))
  if (!deleted) throw notFoundGoal()
  return c.body(null, 204)
})
