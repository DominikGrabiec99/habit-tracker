import { apiFetch } from '@/client/lib/api'
import { todayResponseSchema } from '@/shared/schemas/today'

export const todayApi = {
  /** Bez `date` = dziś. */
  get: (date?: string) => apiFetch(date ? `/api/today?date=${date}` : '/api/today', { schema: todayResponseSchema }),
}
