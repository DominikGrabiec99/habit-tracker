import { eq, sql } from 'drizzle-orm'
import { Hono, type Context } from 'hono'
import { getDb } from '@/db/client'
import { findGoal } from '@/db/queries/goals'
import { findProject } from '@/db/queries/projects'
import { scheduleTaskQuery } from '@/db/queries/calendar'
import { allTagsQuery } from '@/db/queries/tags'
import {
  backlogQuery,
  completeRecurringStatements,
  copyDayStatements,
  copySourceQuery,
  dayTitlesQuery,
  deleteOpenSuccessorQuery,
  deleteTaskQuery,
  doneCursor,
  doneTasksQuery,
  findTask,
  insertSubtaskQuery,
  insertTaskQuery,
  insertTaskTagsQuery,
  moveManyQuery,
  moveTaskQuery,
  openTasksQuery,
  parseDoneCursor,
  rowRecurrence,
  scheduleManyQuery,
  setStatusQuery,
  setTagsQueries,
  subtaskStatsQuery,
  successorOfQuery,
  subtasksQuery,
  taskByIdQuery,
  taskDetailQuery,
  taskRowQuery,
  toTaskDetailDto,
  toTaskDto,
  updateTaskQuery,
  updateTitleQuery,
} from '@/db/queries/tasks'
import { ERROR_CODES } from '@/shared/api-error'
import { scheduleInputSchema } from '@/shared/schemas/calendar'
import { addDays, nowIso, todayInWarsaw } from '@/shared/date'
import { PLAN_MAX_DAYS_AHEAD } from '@/shared/goals'
import { dailyPlanItems } from '@/db/schema'
import {
  copyDaySchema,
  doneQuerySchema,
  moveToTomorrowSchema,
  scheduleManySchema,
  type TasksBacklogResponse,
  subtaskInputSchema,
  taskInputSchema,
  taskStatusSchema,
  taskTitleSchema,
  type CopyDayResponse,
  type TasksDoneResponse,
  type TasksListResponse,
} from '@/shared/schemas/tasks'
import { BACKLOG_LIMIT, COPY_DAY_LIMIT, DONE_PAGE_SIZE, MAX_SUBTASKS, nextOccurrence, OPEN_TASKS_LIMIT } from '@/shared/tasks'
import type { AppEnv } from '../env'
import { AppError, parseJson, parseQuery } from '../middleware/errors'

export const taskRoutes = new Hono<AppEnv>()

const notFoundTask = () => new AppError(404, ERROR_CODES.NOT_FOUND, 'Nie znaleziono zadania.')
const invalid = (message: string, field?: string) => new AppError(400, ERROR_CODES.VALIDATION_ERROR, message, field)

function idParam(c: Context): number {
  const id = Number(c.req.param('id'))
  if (!Number.isSafeInteger(id)) throw notFoundTask()
  return id
}

taskRoutes.get('/', async (c) => {
  const db = getDb(c.env.DB)
  const [rows, tags] = await db.batch([openTasksQuery(db), allTagsQuery(db)])
  const body: TasksListResponse = {
    today: todayInWarsaw(),
    items: rows.slice(0, OPEN_TASKS_LIMIT).map(toTaskDto),
    tags,
    truncated: rows.length > OPEN_TASKS_LIMIT,
  }
  return c.json(body)
})

taskRoutes.get('/done', async (c) => {
  const query = parseQuery(c, doneQuerySchema)
  const cursor = query.cursor ? parseDoneCursor(query.cursor) : null
  if (query.cursor && !cursor) throw invalid('Nieprawidłowy kursor.', 'cursor')
  const db = getDb(c.env.DB)
  const [rows, tags] = await db.batch([doneTasksQuery(db, { cursor, tagId: query.tagId }), allTagsQuery(db)])
  const page = rows.slice(0, DONE_PAGE_SIZE).map(toTaskDto)
  const last = page[page.length - 1]
  const body: TasksDoneResponse = {
    items: page,
    tags,
    nextCursor: rows.length > DONE_PAGE_SIZE && last ? doneCursor(last) : null,
  }
  return c.json(body)
})

taskRoutes.get('/backlog', async (c) => {
  const db = getDb(c.env.DB)
  const [rows, tags] = await db.batch([backlogQuery(db), allTagsQuery(db)])
  const body: TasksBacklogResponse = {
    items: rows.slice(0, BACKLOG_LIMIT).map(toTaskDto),
    tags,
    truncated: rows.length > BACKLOG_LIMIT,
  }
  return c.json(body)
})

/** Planuje wiele zadań bez daty na dzień (dziś … dziś + 30) albo cofa je na listę (`date: null`). */
taskRoutes.post('/schedule-many', async (c) => {
  const { ids, date } = await parseJson(c, scheduleManySchema)
  const today = todayInWarsaw()
  if (date !== null && (date < today || date > addDays(today, PLAN_MAX_DAYS_AHEAD))) {
    throw invalid(`Wybierz dzień od dziś do ${PLAN_MAX_DAYS_AHEAD} dni naprzód.`, 'date')
  }
  const updated = await scheduleManyQuery(getDb(c.env.DB), ids, date, nowIso())
  return c.json({ updated: updated.length, ids: updated.map((t) => t.id), date })
})

/** Przenosi zbiorczo zadania główne (zaległe albo dzisiejsze + zaległe) na jutro. */
taskRoutes.post('/move-to-tomorrow', async (c) => {
  const { scope } = await parseJson(c, moveToTomorrowSchema)
  const today = todayInWarsaw()
  const date = addDays(today, 1)
  const moved = await moveManyQuery(getDb(c.env.DB), date, today, scope === 'today_and_overdue', nowIso())
  return c.json({ moved: moved.length, date })
})

/**
 * Kopiuje zadania dnia `from` na dzień `to` (jako nowe `todo`, z podzadaniami, tagami, projektem). Pomija powtarzalne
 * i takie, które na `to` już istnieją z tym samym tytułem. Kopiuje też Top 3, jeśli `to` nie ma planu.
 * Odczyty w jednym batchu, zapis w drugim (transakcja) — łącznie kilka zapytań, niezależnie od liczby zadań.
 */
taskRoutes.post('/copy-day', async (c) => {
  const { from, to } = await parseJson(c, copyDaySchema)
  if (to > addDays(todayInWarsaw(), PLAN_MAX_DAYS_AHEAD)) {
    throw invalid(`Zadania można skopiować najwyżej ${PLAN_MAX_DAYS_AHEAD} dni naprzód.`, 'to')
  }
  const db = getDb(c.env.DB)
  const [source, existing, planRows] = await db.batch([
    copySourceQuery(db, from),
    dayTitlesQuery(db, to),
    db.select({ n: sql<number>`count(*)` }).from(dailyPlanItems).where(eq(dailyPlanItems.date, to)),
  ])
  const taken = new Set(existing.map((t) => t.title))
  const ids: number[] = []
  let skipped = 0
  for (const t of source) {
    if (t.recurrenceType !== null || taken.has(t.title) || ids.length >= COPY_DAY_LIMIT) {
      skipped += 1
      continue
    }
    taken.add(t.title)
    ids.push(t.id)
  }
  const copyPlan = Number(planRows[0]?.n ?? 0) === 0
  if (ids.length > 0 || copyPlan) {
    // Plan kopiujemy też wtedy, gdy wszystkie zadania były już na dniu docelowym (mapowanie po tytule).
    await c.env.DB.batch(copyDayStatements(c.env.DB, { ids, from, to, now: nowIso(), copyPlan }))
  }
  const body: CopyDayResponse = { copied: ids.length, skipped, planCopied: false, to }
  if (copyPlan) {
    const [plan] = await db.batch([db.select({ n: sql<number>`count(*)` }).from(dailyPlanItems).where(eq(dailyPlanItems.date, to))])
    body.planCopied = Number(plan[0]?.n ?? 0) > 0
  }
  return c.json(body)
})

async function assertGoal(db: ReturnType<typeof getDb>, goalId: number | null | undefined): Promise<void> {
  if (goalId && !(await findGoal(db, goalId))) throw invalid('Wybrany cel nie istnieje.', 'goalId')
}

async function assertProject(db: ReturnType<typeof getDb>, projectId: number | null | undefined): Promise<void> {
  if (projectId && !(await findProject(db, projectId))) throw invalid('Wybrany projekt nie istnieje.', 'projectId')
}

taskRoutes.post('/', async (c) => {
  const input = await parseJson(c, taskInputSchema)
  const db = getDb(c.env.DB)
  await assertGoal(db, input.goalId)
  await assertProject(db, input.projectId)
  const [created] = await insertTaskQuery(db, input, nowIso())
  if (!created) throw new Error('insert failed')
  const [, rows] = await db.batch([insertTaskTagsQuery(db, created.id, input.tagIds), taskByIdQuery(db, created.id)])
  const row = rows[0]
  if (!row) throw new Error('select failed')
  return c.json({ task: toTaskDto(row) }, 201)
})

taskRoutes.get('/:id{[0-9]+}', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const [rows, subtasks] = await db.batch([taskDetailQuery(db, id), subtasksQuery(db, id)])
  const row = rows[0]
  if (!row) throw notFoundTask()
  return c.json({ task: toTaskDetailDto(row, subtasks) })
})

taskRoutes.put('/:id{[0-9]+}', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const input = await parseJson(c, taskInputSchema)
  const existing = await findTask(db, id)
  if (!existing) throw notFoundTask()
  if (existing.parentId !== null) throw invalid('Podzadanie ma tylko tytuł.')
  await assertGoal(db, input.goalId)
  await assertProject(db, input.projectId)
  const tagQueries = setTagsQueries(db, id, input.tagIds)
  const results = await db.batch([updateTaskQuery(db, id, input, nowIso()), tagQueries[0], tagQueries[1], taskByIdQuery(db, id)])
  const row = results[3][0]
  if (!row) throw notFoundTask()
  return c.json({ task: toTaskDto(row) })
})

taskRoutes.patch('/:id{[0-9]+}', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const { title } = await parseJson(c, taskTitleSchema)
  const [, rows] = await db.batch([updateTitleQuery(db, id, title, nowIso()), taskByIdQuery(db, id)])
  const row = rows[0]
  if (!row) throw notFoundTask()
  return c.json({ task: toTaskDto(row) })
})

taskRoutes.patch('/:id{[0-9]+}/status', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const { status } = await parseJson(c, taskStatusSchema)
  const row = await findTask(db, id)
  if (!row) throw notFoundTask()
  const now = nowIso()

  if (row.status === status) {
    const [current] = await taskByIdQuery(db, id)
    if (!current) throw notFoundTask()
    return c.json({ task: toTaskDto(current), spawned: null })
  }

  if (status === 'todo') {
    // Cofnięcie: następnik serii (jeśli nadal otwarty) znika razem z podzadaniami i tagami.
    const results = await db.batch([
      setStatusQuery(db, id, 'todo', now),
      deleteOpenSuccessorQuery(db, row.nextTaskId ?? 0),
      taskByIdQuery(db, id),
    ])
    const current = results[2][0]
    if (!current) throw notFoundTask()
    return c.json({ task: toTaskDto(current), spawned: null })
  }

  const rule = rowRecurrence(row)
  if (!rule || row.parentId !== null || row.nextTaskId !== null || !row.date) {
    const [, rows] = await db.batch([setStatusQuery(db, id, 'done', now), taskByIdQuery(db, id)])
    const current = rows[0]
    if (!current) throw notFoundTask()
    return c.json({ task: toTaskDto(current), spawned: null })
  }

  // Powtarzanie: następne wystąpienie po późniejszej z dat (zadania i dzisiaj) — zawsze jeden otwarty następnik.
  const today = todayInWarsaw()
  const date = nextOccurrence(rule, row.date > today ? row.date : today)
  // Jedna transakcja (patrz `completeRecurringStatements`); odczyty po niej — nie wpływają na atomowość zapisu.
  await c.env.DB.batch(completeRecurringStatements(c.env.DB, id, date, now))
  const [rows, successors] = await db.batch([taskByIdQuery(db, id), successorOfQuery(db, id)])
  const task = rows[0]
  const spawned = successors[0]
  if (!task) throw notFoundTask()
  return c.json({ task: toTaskDto(task), spawned: spawned ? toTaskDto(spawned) : null })
})

/** Zmiana terminu (przeciąganie w kalendarzu): data + godzina, czas trwania zostaje (czyszczony bez godziny). */
taskRoutes.patch('/:id{[0-9]+}/schedule', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const { date, startTime } = await parseJson(c, scheduleInputSchema)
  // Jeden UPDATE ... WHERE parent_id IS NULL RETURNING + odczyt DTO w batchu; osobny odczyt tylko na ścieżce błędu
  // (żeby odróżnić 404 od „podzadanie nie ma terminu”).
  const [updated, rows] = await db.batch([scheduleTaskQuery(db, id, date, startTime, nowIso()), taskByIdQuery(db, id)])
  const row = rows[0]
  if (updated.length === 0 || !row) {
    const existing = await findTask(db, id)
    if (!existing) throw notFoundTask()
    throw invalid('Podzadanie nie ma terminu.')
  }
  return c.json({ task: toTaskDto(row) })
})

taskRoutes.post('/:id{[0-9]+}/subtasks', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const { title } = await parseJson(c, subtaskInputSchema)
  const [parents, stats] = await db.batch([taskRowQuery(db, id), subtaskStatsQuery(db, id)])
  const parent = parents[0]
  if (!parent) throw notFoundTask()
  if (parent.parentId !== null) throw invalid('Podzadanie nie może mieć własnych podzadań.')
  if (Number(stats[0]?.count ?? 0) >= MAX_SUBTASKS) {
    throw invalid(`Zadanie może mieć najwyżej ${MAX_SUBTASKS} podzadań.`, 'title')
  }
  const [subtask] = await insertSubtaskQuery(db, id, title, Number(stats[0]?.maxSort ?? 0) + 1, nowIso())
  if (!subtask) throw new Error('insert failed')
  return c.json({ subtask }, 201)
})

taskRoutes.post('/:id{[0-9]+}/move-to-tomorrow', async (c) => {
  const db = getDb(c.env.DB)
  const id = idParam(c)
  const row = await findTask(db, id)
  if (!row) throw notFoundTask()
  if (row.parentId !== null || row.status !== 'todo') throw invalid('Tego zadania nie można przenieść na jutro.')
  const [moved, rows] = await db.batch([moveTaskQuery(db, id, addDays(todayInWarsaw(), 1), nowIso()), taskByIdQuery(db, id)])
  if (moved.length === 0) throw invalid('Tego zadania nie można przenieść na jutro.')
  const current = rows[0]
  if (!current) throw notFoundTask()
  return c.json({ task: toTaskDto(current) })
})

taskRoutes.delete('/:id{[0-9]+}', async (c) => {
  const [deleted] = await deleteTaskQuery(getDb(c.env.DB), idParam(c))
  if (!deleted) throw notFoundTask()
  return c.body(null, 204)
})
