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

export function clearPlanQuery(db: Db, date: string) {
  return db.delete(dailyPlanItems).where(eq(dailyPlanItems.date, date))
}

export function insertPlanQuery(db: Db, date: string, items: PlanItemInput[]) {
  return db.insert(dailyPlanItems).values(
    items.map((item, i) => ({
      date,
      position: i + 1,
      taskId: 'taskId' in item ? item.taskId : null,
      goalId: 'goalId' in item ? item.goalId : null,
    })),
  )
}

/** Id istniejących zadań głównych (nie podzadań) ze wskazanej listy. */
export function mainTaskIdsQuery(db: Db, ids: number[]) {
  return db
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(inArray(tasks.id, ids), isNull(tasks.parentId)))
}
