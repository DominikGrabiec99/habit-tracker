import { apiFetch } from '@/client/lib/api'
import { todayResponseSchema } from '@/shared/schemas/today'

export const todayApi = {
  get: () => apiFetch('/api/today', { schema: todayResponseSchema }),
}
