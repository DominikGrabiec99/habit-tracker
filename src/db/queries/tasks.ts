import { and, asc, desc, eq, inArray, isNull, lt, lte, gte, or, sql, type SQL } from 'drizzle-orm'
import { daysToMask, maskToDays } from '@/shared/habits'
import type { RecurrenceInput, SubtaskDto, TaskDetailDto, TaskDto, TaskInput } from '@/shared/schemas/tasks'
import { BACKLOG_LIMIT, DONE_PAGE_SIZE, OPEN_TASKS_LIMIT, OVERDUE_TODAY_LIMIT } from '@/shared/tasks'

/** Ile wierszy czytamy przy kopiowaniu dnia (limit kopiowania + zapas na powtarzalne i duplikaty). */
const COPY_DAY_READ_LIMIT = 500
import type { Db } from '../client'
import { tasks, taskTags, type TaskRow } from '../schema'

type RecurrenceColumns = Pick<TaskRow, 'recurrenceType' | 'recurrenceDays' | 'recurrenceMonthDay'>

function recurrenceColumns(rule: RecurrenceInput | null): RecurrenceColumns {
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
  'id' | 'title' | 'date' | 'startTime' | 'durationMin' | 'priority' | 'status' | 'completedAt' | 'goalId' | 'projectId' | 'sort'
> &
  RecurrenceColumns & {
    subtaskTotal: number
    subtaskDone: number
    tagIds: string | null
    hasNotes: number
  }

/** Pola listy — liczniki podzadań, tagi i flaga notatek liczone w SQL (skorelowane podzapytania po indeksach). */
function taskListFields() {
  return {
    id: tasks.id,
    title: tasks.title,
    date: tasks.date,
    startTime: tasks.startTime,
    durationMin: tasks.durationMin,
    priority: tasks.priority,
    status: tasks.status,
    completedAt: tasks.completedAt,
    goalId: tasks.goalId,
    projectId: tasks.projectId,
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
    goalId: row.goalId,
    projectId: row.projectId,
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
/** Jak `MAIN`, ale z unarnym plusem — planer nie wybiera wtedy `tasks_parent_idx` (mało selektywny: prawie wszystkie wiersze to NULL). */
const MAIN_NO_INDEX = sql`+${tasks.parentId} IS NULL`

/** Otwarte zadania główne (indeks status+date); `OPEN_TASKS_LIMIT + 1`, by wykryć obcięcie. */
export function openTasksQuery(db: Db) {
  return taskListSelect(db)
    .where(and(eq(tasks.status, 'todo'), MAIN))
    .orderBy(...listOrder)
    .limit(OPEN_TASKS_LIMIT + 1)
}

/** Zadania główne z datą = dziś, dowolny status. `status IN` + `+parent_id` pozwalają użyć indeksu (status, date). */
export function todayItemsQuery(db: Db, today: string) {
  return taskListSelect(db)
    .where(and(inArray(tasks.status, ['todo', 'done']), eq(tasks.date, today), MAIN_NO_INDEX))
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
    // goalId: undefined = bez zmiany (drizzle pomija undefined w UPDATE).
    goalId: input.goalId,
    projectId: input.projectId,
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

/**
 * Odhaczenie zadania z serii jako jedna transakcja (`D1Database.batch`): zamknięcie, następnik, powiązanie,
 * kopia podzadań i tagów. Raw SQL, bo drizzle nie pozwala w batchu na `INSERT (kolumny) SELECT` z warunkiem.
 *
 * Następnik wstawiany jest warunkowo — tylko gdy to żądanie właśnie zamknęło zadanie
 * (`status='done' AND completed_at=now`) i nie ma ono jeszcze następnika. Przegrany wyścig dwóch „done”
 * nic nie wstawia (`changes() = 0`), więc nie zostaje osierocony następnik. Podzadania i tagi kopiujemy
 * tylko do następnika, który jeszcze ich nie ma.
 */
export function completeRecurringStatements(d1: D1Database, id: number, date: string, now: string): D1PreparedStatement[] {
  const successor = '(SELECT next_task_id FROM tasks WHERE id = ?1 AND completed_at = ?3)'
  return [
    d1
      .prepare(
        `UPDATE tasks SET status = 'done', completed_at = ?3, updated_at = ?3 WHERE id = ?1 AND status = 'todo'`,
      )
      .bind(id, date, now),
    d1
      .prepare(
        `INSERT INTO tasks (title, notes, date, start_time, duration_min, priority, status, recurrence_type,
                            recurrence_days, recurrence_month_day, sort, created_at, updated_at)
         SELECT title, notes, ?2, start_time, duration_min, priority, 'todo', recurrence_type,
                recurrence_days, recurrence_month_day, sort, ?3, ?3
         FROM tasks
         WHERE id = ?1 AND status = 'done' AND completed_at = ?3 AND next_task_id IS NULL AND parent_id IS NULL`,
      )
      .bind(id, date, now),
    // changes() = 1 tylko wtedy, gdy poprzedni INSERT coś wstawił — wtedy last_insert_rowid() to nasz następnik.
    d1
      .prepare(
        `UPDATE tasks SET next_task_id = last_insert_rowid()
         WHERE id = ?1 AND status = 'done' AND completed_at = ?3 AND next_task_id IS NULL AND changes() = 1`,
      )
      .bind(id, date, now),
    d1
      .prepare(
        `INSERT INTO tasks (title, parent_id, status, sort, created_at, updated_at)
         SELECT title, ${successor}, 'todo', sort, ?3, ?3
         FROM tasks
         WHERE parent_id = ?1 AND ${successor} IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM tasks c WHERE c.parent_id = ${successor})`,
      )
      .bind(id, date, now),
    d1
      .prepare(
        `INSERT INTO task_tags (task_id, tag_id)
         SELECT ${successor}, tag_id
         FROM task_tags
         WHERE task_id = ?1 AND ${successor} IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM task_tags t WHERE t.task_id = ${successor})`,
      )
      .bind(id, date, now),
  ]
}

/** Następnik zadania (jeśli istnieje) — ta sama lista pól co `taskByIdQuery`. */
export function successorOfQuery(db: Db, id: number) {
  return taskListSelect(db).where(sql`${tasks.id} = (SELECT next_task_id FROM tasks WHERE id = ${id})`).limit(1)
}

/** Cofnięcie odhaczenia: usuwa następnika serii, jeśli nadal jest otwarty (kaskadowo podzadania i tagi). */
export function deleteOpenSuccessorQuery(db: Db, id: number) {
  return db.delete(tasks).where(and(eq(tasks.id, id), eq(tasks.status, 'todo')))
}

export function moveTaskQuery(db: Db, id: number, date: string, now: string) {
  return db
    .update(tasks)
    .set({ date, updatedAt: now })
    .where(and(eq(tasks.id, id), eq(tasks.status, 'todo'), MAIN))
    .returning({ id: tasks.id })
}

/** Zbiorcze przeniesienie otwartych zadań głównych (indeks status+date). */
export function moveManyQuery(db: Db, date: string, upTo: string, inclusive: boolean, now: string) {
  return db
    .update(tasks)
    .set({ date, updatedAt: now })
    .where(and(eq(tasks.status, 'todo'), MAIN, inclusive ? lte(tasks.date, upTo) : lt(tasks.date, upTo)))
    .returning({ id: tasks.id })
}

/** Zadania główne dnia do skopiowania (id, tytuł, czy powtarzalne); indeks (status, date). */
export function copySourceQuery(db: Db, day: string) {
  return db
    .select({ id: tasks.id, title: tasks.title, recurrenceType: tasks.recurrenceType })
    .from(tasks)
    .where(and(inArray(tasks.status, ['todo', 'done']), eq(tasks.date, day), MAIN_NO_INDEX))
    .orderBy(asc(tasks.id))
    .limit(COPY_DAY_READ_LIMIT)
}

/** Tytuły zadań głównych dnia docelowego (wykrywanie duplikatów). */
export function dayTitlesQuery(db: Db, day: string) {
  return db
    .select({ title: tasks.title })
    .from(tasks)
    .where(and(inArray(tasks.status, ['todo', 'done']), eq(tasks.date, day), MAIN_NO_INDEX))
    .limit(COPY_DAY_READ_LIMIT)
}

/**
 * Kopiowanie dnia jako jedna transakcja (`D1Database.batch`) — raw SQL, bo potrzebne jest `INSERT ... SELECT` z mapowaniem
 * starych zadań na nowe. Nowe zadanie rozpoznajemy po (tytuł, data docelowa, `created_at = now`); tytuły kopiowanych są
 * unikalne (deduplikacja w JS), a istniejące na dniu docelowym zadania o tym samym tytule są pominięte, więc mapowanie jest 1:1.
 * Podzadania wracają jako `todo`, tagi i projekt zostają, cel (`goal_id`) nie jest kopiowany.
 */
export function copyDayStatements(d1: D1Database, args: { ids: number[]; to: string; from: string; now: string; copyPlan: boolean }): D1PreparedStatement[] {
  const { ids, to, from, now, copyPlan } = args
  const json = JSON.stringify(ids)
  const created = `n.date = ?2 AND n.created_at = ?3 AND n.status = 'todo' AND n.parent_id IS NULL`
  const statements = [
    d1
      .prepare(
        `INSERT INTO tasks (title, notes, date, start_time, duration_min, priority, status, project_id, sort, created_at, updated_at)
         SELECT title, notes, ?2, start_time, duration_min, priority, 'todo', project_id, sort, ?3, ?3
         FROM tasks WHERE id IN (SELECT value FROM json_each(?1)) ORDER BY id`,
      )
      .bind(json, to, now),
    d1
      .prepare(
        `INSERT INTO tasks (title, parent_id, status, sort, created_at, updated_at)
         SELECT s.title, n.id, 'todo', s.sort, ?3, ?3
         FROM tasks p JOIN tasks s ON s.parent_id = p.id JOIN tasks n ON n.title = p.title AND ${created}
         WHERE p.id IN (SELECT value FROM json_each(?1)) ORDER BY s.id`,
      )
      .bind(json, to, now),
    d1
      .prepare(
        `INSERT INTO task_tags (task_id, tag_id)
         SELECT n.id, tt.tag_id
         FROM tasks p JOIN task_tags tt ON tt.task_id = p.id JOIN tasks n ON n.title = p.title AND ${created}
         WHERE p.id IN (SELECT value FROM json_each(?1))`,
      )
      .bind(json, to, now),
  ]
  if (copyPlan) {
    // Pozycje planu wskazujące zadania (cele dnia są przypięte do konkretnego dnia — nie kopiujemy). Zadanie pominięte jako
    // duplikat mapuje się na istniejące na dniu docelowym; `NOT EXISTS` pilnuje, by nie nadpisać planu dnia docelowego.
    statements.push(
      d1
        .prepare(
          `INSERT INTO daily_plan_items (date, position, task_id, goal_id)
           SELECT ?2, ROW_NUMBER() OVER (ORDER BY dp.position), MIN(n.id), NULL
           FROM daily_plan_items dp
           JOIN tasks p ON p.id = dp.task_id
           JOIN tasks n ON n.title = p.title AND n.date = ?2 AND n.status IN ('todo','done') AND n.parent_id IS NULL
           WHERE dp.date = ?4 AND dp.task_id IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM daily_plan_items x WHERE x.date = ?2)
           GROUP BY dp.position`,
        )
        .bind(json, to, now, from),
    )
  }
  return statements
}

/** Otwarte zadania główne bez daty (indeks status+date): pilne, potem najnowsze; `BACKLOG_LIMIT + 1`, by wykryć obcięcie. */
export function backlogQuery(db: Db) {
  return taskListSelect(db)
    .where(and(eq(tasks.status, 'todo'), isNull(tasks.date), MAIN_NO_INDEX))
    .orderBy(sql`${tasks.priority} = 'high' DESC`, desc(tasks.createdAt), desc(tasks.id))
    .limit(BACKLOG_LIMIT + 1)
}

/**
 * Zbiorcze planowanie po PK. Tylko otwarte zadania główne bez powtarzania (seria wymaga daty).
 * Z datą rusza wyłącznie zadania bez daty — nieaktualna lista nie przesunie już zaplanowanych.
 * `date = null` czyści też godzinę i czas trwania. Unarne plusy: planer ma zostać przy PK.
 */
export function scheduleManyQuery(db: Db, ids: number[], date: string | null, now: string) {
  return db
    .update(tasks)
    .set({ date, updatedAt: now, ...(date === null ? { startTime: null, durationMin: null } : {}) })
    .where(
      and(
        inArray(tasks.id, ids),
        sql`+${tasks.status} = 'todo'`,
        MAIN_NO_INDEX,
        isNull(tasks.recurrenceType),
        date === null ? undefined : sql`+${tasks.date} IS NULL`,
      ),
    )
    .returning({ id: tasks.id })
}
