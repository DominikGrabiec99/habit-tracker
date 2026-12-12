import { and, asc, desc, eq, inArray, isNull, lt, lte, gte, or, sql, type SQL } from 'drizzle-orm'
import { daysToMask, maskToDays } from '@/shared/habits'
import type { RecurrenceInput, SubtaskDto, TaskDetailDto, TaskDto, TaskInput } from '@/shared/schemas/tasks'
import { DONE_PAGE_SIZE, OPEN_TASKS_LIMIT, OVERDUE_TODAY_LIMIT } from '@/shared/tasks'
import type { Db } from '../client'
import { tasks, taskTags, type TaskRow } from '../schema'

type RecurrenceColumns = Pick<TaskRow, 'recurrenceType' | 'recurrenceDays' | 'recurrenceMonthDay'>

export function recurrenceColumns(rule: RecurrenceInput | null): RecurrenceColumns {
  if (!rule) return { recurrenceType: null, recurrenceDays: null, recurrenceMonthDay: null }
  if (rule.type === 'daily') return { recurrenceType: 'daily', recurrenceDays: null, recurrenceMonthDay: null }
  if (rule.type === 'weekly') return { recurrenceType: 'weekly', recurrenceDays: daysToMask([rule.day]), recurrenceMonthDay: null }
  if (rule.type === 'weekdays') return { recurrenceType: 'weekdays', recurrenceDays: daysToMask(rule.days), recurrenceMonthDay: null }
  return { recurrenceType: 'monthly', recurrenceDays: null, recurrenceMonthDay: rule.monthDay }
}

export function rowRecurrence(row: RecurrenceColumns): RecurrenceInput | null {
  switch (row.recurrenceType) {
    case 'daily':
      return { type: 'daily' }
    case 'weekly':
      return { type: 'weekly', day: maskToDays(row.recurrenceDays ?? 0)[0] ?? 0 }
    case 'weekdays':
      return { type: 'weekdays', days: maskToDays(row.recurrenceDays ?? 0) }
    case 'monthly':
      return { type: 'monthly', monthDay: row.recurrenceMonthDay ?? 1 }
    default:
      return null
  }
}

export type TaskListRow = Pick<
  TaskRow,
  'id' | 'title' | 'date' | 'startTime' | 'durationMin' | 'priority' | 'status' | 'completedAt' | 'sort'
> &
  RecurrenceColumns & {
    subtaskTotal: number
    subtaskDone: number
    tagIds: string | null
    hasNotes: number
  }

/** Pola listy — liczniki podzadań, tagi i flaga notatek liczone w SQL (skorelowane podzapytania po indeksach). */
export function taskListFields() {
  return {
    id: tasks.id,
    title: tasks.title,
    date: tasks.date,
    startTime: tasks.startTime,
    durationMin: tasks.durationMin,
    priority: tasks.priority,
    status: tasks.status,
    completedAt: tasks.completedAt,
    recurrenceType: tasks.recurrenceType,
    recurrenceDays: tasks.recurrenceDays,
    recurrenceMonthDay: tasks.recurrenceMonthDay,
    sort: tasks.sort,
    subtaskTotal: sql<number>`(SELECT count(*) FROM tasks s WHERE s.parent_id = tasks.id)`,
    subtaskDone: sql<number>`(SELECT count(*) FROM tasks s WHERE s.parent_id = tasks.id AND s.status = 'done')`,
    tagIds: sql<string | null>`(SELECT group_concat(tag_id) FROM task_tags WHERE task_id = tasks.id)`,
    hasNotes: sql<number>`(tasks.notes IS NOT NULL)`,
  }
}

export function taskListSelect(db: Db) {
  return db.select(taskListFields()).from(tasks)
}

export function toTaskDto(row: TaskListRow): TaskDto {
  return {
    id: row.id,
    title: row.title,
    date: row.date,
    startTime: row.startTime,
    durationMin: row.durationMin,
    priority: row.priority,
    status: row.status,
    completedAt: row.completedAt,
    recurrence: rowRecurrence(row),
    tagIds: row.tagIds ? row.tagIds.split(',').map(Number) : [],
    subtaskCount: { total: Number(row.subtaskTotal), done: Number(row.subtaskDone) },
    hasNotes: Number(row.hasNotes) === 1,
    sort: row.sort,
  }
}

export function toTaskDetailDto(row: TaskListRow & { notes: string | null }, subtasks: SubtaskDto[]): TaskDetailDto {
  return { ...toTaskDto(row), notes: row.notes, subtasks }
}

/** Kolejność na Dziś: godzina (puste na końcu), pilne, sort, id. */
const dayOrder = [
  sql`${tasks.startTime} IS NULL`,
  asc(tasks.startTime),
  sql`${tasks.priority} = 'high' DESC`,
  asc(tasks.sort),
  asc(tasks.id),
]

/** Kolejność listy: z datą rosnąco (bez daty na końcu), potem jak na Dziś. */
const listOrder = [sql`${tasks.date} IS NULL`, asc(tasks.date), ...dayOrder]

/** Odpowiednik `listOrder` dla scalania list w JS (zaległe todo + zaległe zrobione). */
export function compareTasks(a: TaskDto, b: TaskDto): number {
  const byDate = (a.date ?? '9999').localeCompare(b.date ?? '9999')
  if (byDate !== 0) return byDate
  if ((a.startTime === null) !== (b.startTime === null)) return a.startTime === null ? 1 : -1
  const byTime = (a.startTime ?? '').localeCompare(b.startTime ?? '')
  if (byTime !== 0) return byTime
  if (a.priority !== b.priority) return a.priority === 'high' ? -1 : 1
  return a.sort - b.sort || a.id - b.id
}

const MAIN = isNull(tasks.parentId)

/** Otwarte zadania główne (indeks status+date); `OPEN_TASKS_LIMIT + 1`, by wykryć obcięcie. */
export function openTasksQuery(db: Db) {
  return taskListSelect(db)
    .where(and(eq(tasks.status, 'todo'), MAIN))
    .orderBy(...listOrder)
    .limit(OPEN_TASKS_LIMIT + 1)
}

/** Zadania główne z datą = dziś, dowolny status. `status IN` pozwala użyć indeksu (status, date). */
export function todayItemsQuery(db: Db, today: string) {
  return taskListSelect(db)
    .where(and(inArray(tasks.status, ['todo', 'done']), eq(tasks.date, today), MAIN))
    .orderBy(...dayOrder)
    .limit(200)
}

export function overdueTodoQuery(db: Db, today: string) {
  return taskListSelect(db)
    .where(and(eq(tasks.status, 'todo'), lt(tasks.date, today), MAIN))
    .orderBy(...listOrder)
    .limit(OVERDUE_TODAY_LIMIT)
}

/** Zaległe zrobione dzisiaj (completed_at od początku doby) — zostają na liście do końca dnia. */
export function overdueDoneQuery(db: Db, today: string, dayStartIso: string) {
  return taskListSelect(db)
    .where(and(eq(tasks.status, 'done'), gte(tasks.completedAt, dayStartIso), lt(tasks.date, today), MAIN))
    .orderBy(...listOrder)
    .limit(OVERDUE_TODAY_LIMIT)
}

export function parseDoneCursor(cursor: string): { completedAt: string; id: number } | null {
  const idx = cursor.lastIndexOf('|')
  if (idx <= 0) return null
  const id = Number(cursor.slice(idx + 1))
  if (!Number.isSafeInteger(id) || id <= 0) return null
  return { completedAt: cursor.slice(0, idx), id }
}

export function doneCursor(dto: Pick<TaskDto, 'completedAt' | 'id'>): string {
  return `${dto.completedAt ?? ''}|${dto.id}`
}

/** Strona zrobionych (completed_at DESC, id DESC) — `DONE_PAGE_SIZE + 1` wierszy, by znać kolejną stronę. */
export function doneTasksQuery(db: Db, opts: { cursor: { completedAt: string; id: number } | null; tagId: number | undefined }) {
  const conditions: SQL[] = [eq(tasks.status, 'done'), MAIN]
  if (opts.cursor) {
    const cond = or(
      lt(tasks.completedAt, opts.cursor.completedAt),
      and(eq(tasks.completedAt, opts.cursor.completedAt), lt(tasks.id, opts.cursor.id)),
    )
    if (cond) conditions.push(cond)
  }
  if (opts.tagId !== undefined) {
    conditions.push(sql`tasks.id IN (SELECT task_id FROM task_tags WHERE tag_id = ${opts.tagId})`)
  }
  return taskListSelect(db)
    .where(and(...conditions))
    .orderBy(desc(tasks.completedAt), desc(tasks.id))
    .limit(DONE_PAGE_SIZE + 1)
}

export function taskByIdQuery(db: Db, id: number) {
  return taskListSelect(db).where(eq(tasks.id, id)).limit(1)
}

export function taskDetailQuery(db: Db, id: number) {
  return db
    .select({ ...taskListFields(), notes: tasks.notes })
    .from(tasks)
    .where(eq(tasks.id, id))
    .limit(1)
}

export function subtasksQuery(db: Db, parentId: number) {
  return db
    .select({ id: tasks.id, title: tasks.title, status: tasks.status, sort: tasks.sort })
    .from(tasks)
    .where(eq(tasks.parentId, parentId))
    .orderBy(asc(tasks.sort), asc(tasks.id))
    .limit(100)
}

export function taskRowQuery(db: Db, id: number) {
  return db.select().from(tasks).where(eq(tasks.id, id)).limit(1)
}

export async function findTask(db: Db, id: number): Promise<TaskRow | undefined> {
  const rows = await taskRowQuery(db, id)
  return rows[0]
}

/** Liczba podzadań i największy `sort` (indeks parent_id). */
export function subtaskStatsQuery(db: Db, parentId: number) {
  return db
    .select({ count: sql<number>`count(*)`, maxSort: sql<number>`coalesce(max(${tasks.sort}), 0)` })
    .from(tasks)
    .where(eq(tasks.parentId, parentId))
}

/** `sort` nowego zadania głównego = największy wśród otwartych + 1 (indeks status+date). */
const NEXT_SORT = sql<number>`(SELECT coalesce(max(sort), 0) + 1 FROM tasks WHERE status = 'todo' AND parent_id IS NULL)`

function inputColumns(input: TaskInput) {
  return {
    title: input.title,
    notes: input.notes,
    date: input.date,
    startTime: input.startTime,
    durationMin: input.durationMin,
    priority: input.priority,
    ...recurrenceColumns(input.recurrence),
  }
}

export function insertTaskQuery(db: Db, input: TaskInput, now: string) {
  return db
    .insert(tasks)
    .values({ ...inputColumns(input), sort: NEXT_SORT, createdAt: now, updatedAt: now })
    .returning({ id: tasks.id })
}

export function insertSubtaskQuery(db: Db, parentId: number, title: string, sort: number, now: string) {
  return db
    .insert(tasks)
    .values({ title, parentId, sort, createdAt: now, updatedAt: now })
    .returning({ id: tasks.id, title: tasks.title, status: tasks.status, sort: tasks.sort })
}

export function updateTaskQuery(db: Db, id: number, input: TaskInput, now: string) {
  return db
    .update(tasks)
    .set({ ...inputColumns(input), updatedAt: now })
    .where(and(eq(tasks.id, id), MAIN))
}

export function updateTitleQuery(db: Db, id: number, title: string, now: string) {
  return db.update(tasks).set({ title, updatedAt: now }).where(eq(tasks.id, id))
}

export function deleteTaskQuery(db: Db, id: number) {
  return db.delete(tasks).where(eq(tasks.id, id)).returning({ id: tasks.id })
}

export function setTagsQueries(db: Db, taskId: number, tagIds: number[]) {
  return [
    db.delete(taskTags).where(eq(taskTags.taskId, taskId)),
    insertTaskTagsQuery(db, taskId, tagIds),
  ] as const
}

/** Tagi ze wskazanych id (nieistniejące są pomijane) — jedno zapytanie z json_each. */
export function insertTaskTagsQuery(db: Db, taskId: number, tagIds: number[]) {
  return db
    .insert(taskTags)
    .select(
      sql`SELECT ${taskId}, value FROM json_each(${JSON.stringify(tagIds)}) WHERE value IN (SELECT id FROM tags)`,
    )
}

export function setStatusQuery(db: Db, id: number, status: 'todo' | 'done', now: string) {
  return db
    .update(tasks)
    .set({ status, completedAt: status === 'done' ? now : null, updatedAt: now })
    .where(and(eq(tasks.id, id), eq(tasks.status, status === 'done' ? 'todo' : 'done')))
}

/** Następne wystąpienie serii: kopia zadania z nową datą (bez podzadań i tagów — te dokłada `copyChildrenQueries`). */
export function spawnNextQuery(db: Db, row: TaskRow, date: string, now: string) {
  return db
    .insert(tasks)
    .values({
      title: row.title,
      notes: row.notes,
      date,
      startTime: row.startTime,
      durationMin: row.durationMin,
      priority: row.priority,
      recurrenceType: row.recurrenceType,
      recurrenceDays: row.recurrenceDays,
      recurrenceMonthDay: row.recurrenceMonthDay,
      sort: row.sort,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: tasks.id })
}

export function copyChildrenQueries(db: Db, fromId: number, toId: number, now: string) {
  return [
    db.update(tasks).set({ nextTaskId: toId }).where(eq(tasks.id, fromId)),
    // Kolumny w kolejności schematu: id, title, notes, date, start_time, duration_min, priority, status, parent_id,
    // recurrence_type, recurrence_days, recurrence_month_day, next_task_id, completed_at, sort, created_at, updated_at.
    db
      .insert(tasks)
      .select(
        sql`SELECT NULL, title, NULL, NULL, NULL, NULL, 'normal', 'todo', ${toId}, NULL, NULL, NULL, NULL, NULL, sort, ${now}, ${now} FROM tasks WHERE parent_id = ${fromId}`,
      ),
    db.insert(taskTags).select(sql`SELECT ${toId}, tag_id FROM task_tags WHERE task_id = ${fromId}`),
  ] as const
}

/** Cofnięcie odhaczenia: usuwa następnika serii, jeśli nadal jest otwarty (kaskadowo podzadania i tagi). */
export function deleteOpenSuccessorQuery(db: Db, id: number) {
  return db.delete(tasks).where(and(eq(tasks.id, id), eq(tasks.status, 'todo')))
}

export function moveTaskQuery(db: Db, id: number, date: string, now: string) {
  return db.update(tasks).set({ date, updatedAt: now }).where(eq(tasks.id, id))
}

/** Zbiorcze przeniesienie otwartych zadań głównych (indeks status+date). */
export function moveManyQuery(db: Db, date: string, upTo: string, inclusive: boolean, now: string) {
  return db
    .update(tasks)
    .set({ date, updatedAt: now })
    .where(and(eq(tasks.status, 'todo'), MAIN, inclusive ? lte(tasks.date, upTo) : lt(tasks.date, upTo)))
    .returning({ id: tasks.id })
}
