import { apiFetch } from '@/client/lib/api'
import { reviewResponseSchema, type ReviewInputRaw } from '@/shared/schemas/reviews'

export const reviewApi = {
  get: (weekStart: string) => apiFetch(`/api/reviews/${weekStart}`, { schema: reviewResponseSchema }),
  save: (weekStart: string, body: ReviewInputRaw) =>
    apiFetch(`/api/reviews/${weekStart}`, { method: 'PUT', body, schema: reviewResponseSchema }),
}
