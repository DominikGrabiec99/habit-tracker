import { apiFetch } from '@/client/lib/api'
import { planResponseSchema, type PlanInput } from '@/shared/schemas/plan'

export const planApi = {
  save: (date: string, body: PlanInput) => apiFetch(`/api/plan/${date}`, { method: 'PUT', body, schema: planResponseSchema }),
}
