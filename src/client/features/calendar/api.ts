import { apiFetch } from '@/client/lib/api'
import { calendarResponseSchema } from '@/shared/schemas/calendar'

export const calendarApi = {
  get: (from: string, to: string) => apiFetch(`/api/calendar?from=${from}&to=${to}`, { schema: calendarResponseSchema }),
}
