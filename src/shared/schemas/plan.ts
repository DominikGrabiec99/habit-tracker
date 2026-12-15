import { z } from 'zod'
import { addDays } from '../date'
import { PLAN_MAX_DAYS_AHEAD, PLAN_SIZE } from '../goals'
import { goalDtoSchema } from './goals'
import { tagDtoSchema, taskDtoSchema } from './tasks'

/** Dzień, na który można ustawić Top 3: od dziś do dziś + `PLAN_MAX_DAYS_AHEAD`. */
export function isPlannableDay(day: string, today: string): boolean {
  return day >= today && day <= addDays(today, PLAN_MAX_DAYS_AHEAD)
}

const planItemInputSchema = z.union([
  z.object({ taskId: z.number().int().positive() }).strict(),
  z.object({ goalId: z.number().int().positive() }).strict(),
])
export type PlanItemInput = z.infer<typeof planItemInputSchema>

export const planInputSchema = z
  .object({ items: z.array(planItemInputSchema).max(PLAN_SIZE, `Top ${PLAN_SIZE} to najwyżej ${PLAN_SIZE} pozycje.`) })
  .superRefine((v, ctx) => {
    const keys = v.items.map((i) => ('taskId' in i ? `t${i.taskId}` : `g${i.goalId}`))
    if (new Set(keys).size !== keys.length) ctx.addIssue({ code: 'custom', path: ['items'], message: 'Pozycje nie mogą się powtarzać.' })
  })
export type PlanInput = z.infer<typeof planInputSchema>

export const planItemDtoSchema = z.object({
  position: z.number().int().min(1).max(PLAN_SIZE),
  kind: z.enum(['task', 'goal']),
  /** Id zadania albo celu (zależnie od `kind`). */
  id: z.number().int(),
  title: z.string(),
  done: z.boolean(),
})
export type PlanItemDto = z.infer<typeof planItemDtoSchema>

export const planResponseSchema = z.object({ date: z.string(), items: z.array(planItemDtoSchema) })
export type PlanResponse = z.infer<typeof planResponseSchema>

/** Kandydaci do Top 3 wybranego dnia — ten sam kształt co fragment odpowiedzi `/api/today` (`planCandidates`). */
export const planDayResponseSchema = z.object({
  date: z.string(),
  plan: z.object({ items: z.array(planItemDtoSchema) }),
  tasks: z.object({ items: z.array(taskDtoSchema), overdue: z.array(taskDtoSchema), tags: z.array(tagDtoSchema) }),
  goals: z.object({ items: z.array(goalDtoSchema) }),
})
export type PlanDayResponse = z.infer<typeof planDayResponseSchema>
