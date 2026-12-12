import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm'
import type { PlanItemDto, PlanItemInput } from '@/shared/schemas/plan'
import type { Db } from '../client'
import { dailyPlanItems, tasks } from '../schema'

/** Top 3 dnia z tytułami i stanem — zadanie/cel dołączone po PK (jedno zapytanie, ≤ 3 wiersze). */
export function planItemsQuery(db: Db, date: string) {
  return db
    .select({
      position: dailyPlanItems.position,
      taskId: dailyPlanItems.taskId,
      goalId: dailyPlanItems.goalId,
      title: sql<string | null>`coalesce((SELECT t.title FROM tasks t WHERE t.id = daily_plan_items.task_id), (SELECT g.title FROM goals g WHERE g.id = daily_plan_items.goal_id))`,
      done: sql<number>`coalesce((SELECT t.status = 'done' FROM tasks t WHERE t.id = daily_plan_items.task_id), (SELECT g.status = 'done' FROM goals g WHERE g.id = daily_plan_items.goal_id), 0)`,
    })
    .from(dailyPlanItems)
    .where(eq(dailyPlanItems.date, date))
    .orderBy(asc(dailyPlanItems.position))
}

export type PlanRow = Awaited<ReturnType<typeof planItemsQuery>>[number]

export function toPlanItems(rows: PlanRow[]): PlanItemDto[] {
  return rows.flatMap((r): PlanItemDto[] => {
    const id = r.taskId ?? r.goalId
    if (id === null) return []
    return [{ position: r.position, kind: r.taskId !== null ? 'task' : 'goal', id, title: r.title ?? '', done: Number(r.done) === 1 }]
  })
}

/** Warunek „wszystkie wskazane zadania (główne) i cele nadal istnieją” — liczony w tej samej transakcji co zapis. */
function itemsExistSql(items: PlanItemInput[]) {
  const taskIds = items.flatMap((i) => ('taskId' in i ? [i.taskId] : []))
  const goalIds = items.flatMap((i) => ('goalId' in i ? [i.goalId] : []))
  const ids = (list: number[]) => sql.join(list.map((id) => sql`${id}`), sql`, `)
  const tasksOk = taskIds.length > 0 ? sql`(SELECT COUNT(*) FROM tasks WHERE id IN (${ids(taskIds)}) AND parent_id IS NULL) = ${taskIds.length}` : sql`1`
  const goalsOk = goalIds.length > 0 ? sql`(SELECT COUNT(*) FROM goals WHERE id IN (${ids(goalIds)})) = ${goalIds.length}` : sql`1`
  return sql`${tasksOk} AND ${goalsOk}`
}

/**
 * Zastąpienie planu jednym batchem (transakcja): DELETE i INSERT ... SELECT są warunkowane tym samym
 * sprawdzeniem istnienia, więc gdy zadanie/cel zniknie w międzyczasie, nic się nie zmienia (zamiast 500 z FK).
 * Wynik: `inserted` = liczba zapisanych pozycji (0 przy niespełnionym warunku).
 */
export async function replacePlan(db: Db, date: string, items: PlanItemInput[]): Promise<{ inserted: number }> {
  const guard = itemsExistSql(items)
  const clear = db.delete(dailyPlanItems).where(and(eq(dailyPlanItems.date, date), sql`${guard}`))
  if (items.length === 0) {
    await clear
    return { inserted: 0 }
  }
  const rows = sql.join(
    items.map((item, i) => sql`SELECT ${date} AS date, ${i + 1} AS position, ${'taskId' in item ? item.taskId : null} AS task_id, ${'goalId' in item ? item.goalId : null} AS goal_id`),
    sql` UNION ALL `,
  )
  const insert = db
    .insert(dailyPlanItems)
    .select(sql`SELECT date, position, task_id, goal_id FROM (${rows}) WHERE ${guard}`)
    .returning({ position: dailyPlanItems.position })
  const [, inserted] = await db.batch([clear, insert])
  return { inserted: inserted.length }
}

/** Id istniejących zadań głównych (nie podzadań) ze wskazanej listy. */
export function mainTaskIdsQuery(db: Db, ids: number[]) {
  return db
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(inArray(tasks.id, ids), isNull(tasks.parentId)))
}
