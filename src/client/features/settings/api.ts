import { apiFetch } from '@/client/lib/api'
import { icsLinkResponseSchema } from '@/shared/schemas/calendar'

export const icsApi = {
  get: () => apiFetch('/api/settings/ics', { schema: icsLinkResponseSchema }),
  /** Tworzy link albo wymienia token (stary link przestaje działać). */
  rotate: () => apiFetch('/api/settings/ics', { method: 'POST', schema: icsLinkResponseSchema }),
}
