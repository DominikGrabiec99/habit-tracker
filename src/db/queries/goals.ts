import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { GOAL_OPTIONS_LIMIT, GOAL_TASKS_LIMIT, GOALS_LIST_LIMIT, periodEnd, type GoalPeriod } from '@/shared/goals'
import type { GoalDto, GoalInput } from '@/shared/schemas/goals'
import type { Db } from '../client'
import { goals, habits, tasks, type GoalRow } from '../schema'

// --- Postęp celu liczony w SQL -------------------------------------------------------------
// Fragmenty są budowane z ustalonych napisów (bez danych użytkownika), więc `sql.raw` jest bezpieczne.
// Zasady (patrz docs/PLAN.md, „Cele”):
//  - cel mierzalny (target_value albo źródło „zadania”): min(1, wartość / mianownik), status done = 100%;
//  - cel bez własnego źródła: średnia postępów celów podrzędnych (0, gdy ich brak), status done = 100%.

/** Ostatni dzień okresu celu o aliasie `a`. */
function periodEndSql(a: string): string {
  return `(CASE ${a}.period WHEN 'day' THEN ${a}.period_start WHEN 'week' THEN date(${a}.period_start, '+6 days') ELSE date(${a}.period_start, '+1 month', '-1 day') END)`
}

/** Wartość: ręczna, liczba `done` nawyku w okresie (zakres po PK habit_id+date) albo liczba zrobionych zadań. */
function valueSql(a: string): string {
  return `(CASE ${a}.source
    WHEN 'habit' THEN (SELECT count(*) FROM habit_logs hl WHERE hl.habit_id = ${a}.habit_id AND hl.status = 'done' AND hl.date BETWEEN ${a}.period_start AND ${periodEndSql(a)})
    WHEN 'tasks' THEN (SELECT count(*) FROM tasks tk WHERE tk.goal_id = ${a}.id AND tk.status = 'done')
    ELSE ${a}.current_value END)`
}

function taskTotalSql(a: string): string {
  return `(SELECT count(*) FROM tasks tk WHERE tk.goal_id = ${a}.id)`
}

function measurableSql(a: string): string {
  return `(${a}.target_value IS NOT NULL OR ${a}.source = 'tasks')`
}

/** Postęp 0..1; `depth` = ile poziomów celów podrzędnych liczyć (miesiąc → tydzień → dzień = 2). */
function fractionSql(a: string, depth: number): string {
  const denominator = `coalesce(${a}.target_value, ${taskTotalSql(a)})`
  const own = `(CASE WHEN ${denominator} > 0 THEN min(1.0, 1.0 * ${valueSql(a)} / ${denominator}) ELSE 0.0 END)`
  const child = `c${depth}`
  const fromChildren =
    depth > 0
      ? `coalesce((SELECT avg(${fractionSql(child, depth - 1)}) FROM goals ${child} WHERE ${child}.parent_id = ${a}.id), 0.0)`
      : '0.0'
  return `(CASE WHEN ${a}.status = 'done' THEN 1.0 WHEN ${measurableSql(a)} THEN ${own} ELSE ${fromChildren} END)`
}

const A = 'goals'

function goalFields() {
  return {
    id: goals.id,
    title: goals.title,
    period: goals.period,
    periodStart: goals.periodStart,
    parentId: goals.parentId,
    parentTitle: sql<string | null>`(SELECT p.title FROM goals p WHERE p.id = goals.parent_id)`,
    targetValue: goals.targetValue,
    unit: goals.unit,
    source: goals.source,
    habitId: goals.habitId,
    habitName: sql<string | null>`(SELECT h.name FROM habits h WHERE h.id = goals.habit_id)`,
    status: goals.status,
    value: sql<number>`${sql.raw(valueSql(A))}`,
    progress: sql<number>`cast(round(${sql.raw(fractionSql(A, 2))} * 100) AS integer)`,
    childCount: sql<number>`(SELECT count(*) FROM goals ch WHERE ch.parent_id = goals.id)`,
    taskTotal: sql<number>`${sql.raw(taskTotalSql(A))}`,
    taskDone: sql<number>`(SELECT count(*) FROM tasks tk WHERE tk.goal_id = goals.id AND tk.status = 'done')`,
  }
}

export type GoalListRow = Pick<GoalRow, 'id' | 'title' | 'period' | 'periodStart' | 'parentId' | 'targetValue' | 'unit' | 'source' | 'habitId' | 'status'> & {
  parentTitle: string | null
  habitName: string | null
  value: number
  progress: number
  childCount: number
  taskTotal: number
  taskDone: number
}

export function toGoalDto(row: GoalListRow): GoalDto {
  const measurable = row.targetValue !== null || row.source === 'tasks'
  const progress = Math.min(100, Math.max(0, Number(row.progress)))
  return {
    id: row.id,
    title: row.title,
    period: row.period,
    periodStart: row.periodStart,
    periodEnd: periodEnd(row.period, row.periodStart),
    parentId: row.parentId,
    parentTitle: row.parentTitle,
    targetValue: row.targetValue,
    unit: row.unit,
    source: row.source,
    habitId: row.habitId,
    habitName: row.habitName,
    status: row.status,
    value: Number(row.value),
    progress,
    done: row.status === 'done' || (measurable && progress >= 100),
    measurable,
    childCount: Number(row.childCount),
    taskCount: { total: Number(row.taskTotal), done: Number(row.taskDone) },
  }
}

/** Cele jednego okresu (indeks period+period_start). */
export function goalsInPeriodQuery(db: Db, period: GoalPeriod, start: string) {
  return db
    .select(goalFields())
    .from(goals)
    .where(and(eq(goals.period, period), eq(goals.periodStart, start)))
    .orderBy(asc(goals.id))
    .limit(GOALS_LIST_LIMIT + 1)
}

export function goalByIdQuery(db: Db, id: number) {
  return db.select(goalFields()).from(goals).where(eq(goals.id, id)).limit(1)
}

export function goalRowQuery(db: Db, id: number) {
  return db.select().from(goals).where(eq(goals.id, id)).limit(1)
}

export async function findGoal(db: Db, id: number): Promise<GoalRow | undefined> {
  const rows = await goalRowQuery(db, id)
  return rows[0]
}

/** Otwarte cele do podpięcia zadania (indeks status+period_start), najnowsze okresy pierwsze. */
export function goalOptionsQuery(db: Db) {
  return db
    .select({ id: goals.id, title: goals.title, period: goals.period, periodStart: goals.periodStart })
    .from(goals)
    .where(eq(goals.status, 'todo'))
    .orderBy(desc(goals.periodStart), asc(goals.id))
    .limit(GOAL_OPTIONS_LIMIT)
}

export function goalTasksQuery(db: Db, goalId: number) {
  return db
    .select({ id: tasks.id, title: tasks.title, status: tasks.status, date: tasks.date })
    .from(tasks)
    .where(eq(tasks.goalId, goalId))
    .orderBy(asc(tasks.status), asc(tasks.id))
    .limit(GOAL_TASKS_LIMIT)
}

/** Cele dnia (pasek dnia, sekcja „Cele dnia”, wybór do Top 3). */
export function dayGoalsQuery(db: Db, day: string) {
  return goalsInPeriodQuery(db, 'day', day)
}

export function insertGoalQuery(db: Db, input: GoalInput, now: string) {
  return db
    .insert(goals)
    .values({
      title: input.title,
      period: input.period,
      periodStart: input.periodStart,
      parentId: input.parentId,
      targetValue: input.targetValue,
      unit: input.unit,
      currentValue: input.source === 'manual' ? input.currentValue : 0,
      source: input.source,
      habitId: input.source === 'habit' ? input.habitId : null,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: goals.id })
}

/** Okres i data startu nie podlegają zmianie. */
export function updateGoalQuery(db: Db, id: number, input: GoalInput, now: string) {
  return db
    .update(goals)
    .set({
      title: input.title,
      parentId: input.parentId,
      targetValue: input.targetValue,
      unit: input.unit,
      currentValue: input.source === 'manual' ? input.currentValue : 0,
      source: input.source,
      habitId: input.source === 'habit' ? input.habitId : null,
      updatedAt: now,
    })
    .where(eq(goals.id, id))
}

/** Ręczny postęp — tylko dla celów `manual` (pozostałe są liczone automatycznie, więc UPDATE ich nie rusza). */
export function setProgressQuery(db: Db, id: number, value: number, now: string) {
  return db
    .update(goals)
    .set({ currentValue: value, updatedAt: now })
    .where(and(eq(goals.id, id), eq(goals.source, 'manual')))
}

/** Aktywny (niezarchiwizowany) nawyk o danym id — walidacja celu ze źródłem „nawyk”. */
export function activeHabitIdQuery(db: Db, id: number) {
  return db
    .select({ id: habits.id })
    .from(habits)
    .where(and(eq(habits.id, id), isNull(habits.archivedAt)))
    .limit(1)
}

export function setGoalStatusQuery(db: Db, id: number, status: 'todo' | 'done', now: string) {
  return db.update(goals).set({ status, updatedAt: now }).where(eq(goals.id, id))
}

export function deleteGoalQuery(db: Db, id: number) {
  return db.delete(goals).where(eq(goals.id, id)).returning({ id: goals.id })
}

/** Cele o wskazanych id (np. sprawdzenie istnienia przy Top 3). */
export function goalsByIdsQuery(db: Db, ids: number[]) {
  return db
    .select({ id: goals.id, period: goals.period, periodStart: goals.periodStart, targetValue: goals.targetValue, source: goals.source })
    .from(goals)
    .where(inArray(goals.id, ids))
}
