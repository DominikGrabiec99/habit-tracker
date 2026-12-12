import { z } from 'zod'
import { PLAN_SIZE } from '../goals'

export const planItemInputSchema = z.union([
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
