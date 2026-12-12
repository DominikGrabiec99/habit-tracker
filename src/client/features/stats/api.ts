import { apiFetch } from '@/client/lib/api'
import { statsResponseSchema } from '@/shared/schemas/stats'
import type { StatsRange } from '@/shared/stats'

export const statsApi = {
  get: (range: StatsRange, date: string) => apiFetch(`/api/stats?range=${range}&date=${date}`, { schema: statsResponseSchema }),
}
