import { apiFetch } from '@/client/lib/api'
import { planDayResponseSchema, planResponseSchema, type PlanInput } from '@/shared/schemas/plan'

export const planApi = {
  get: (date: string) => apiFetch(`/api/plan/${date}`, { schema: planResponseSchema }),
  candidates: (date: string) => apiFetch(`/api/plan/${date}/candidates`, { schema: planDayResponseSchema }),
  save: (date: string, body: PlanInput) => apiFetch(`/api/plan/${date}`, { method: 'PUT', body, schema: planResponseSchema }),
}
