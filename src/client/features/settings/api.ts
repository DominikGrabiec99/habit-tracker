import { apiFetch } from '@/client/lib/api'
import { notificationSettingsSchema, type NotificationSettings } from '@/shared/notifications'
import { icsLinkResponseSchema } from '@/shared/schemas/calendar'
import { pushStateResponseSchema, pushTestResponseSchema, type PushSubscribeInput } from '@/shared/schemas/push'

export const icsApi = {
  get: () => apiFetch('/api/settings/ics', { schema: icsLinkResponseSchema }),
  /** Tworzy link albo wymienia token (stary link przestaje działać). */
  rotate: () => apiFetch('/api/settings/ics', { method: 'POST', schema: icsLinkResponseSchema }),
}

export const pushApi = {
  state: () => apiFetch('/api/push', { schema: pushStateResponseSchema }),
  subscribe: (body: PushSubscribeInput) => apiFetch('/api/push/subscribe', { method: 'POST', body }),
  unsubscribe: (endpoint: string) => apiFetch('/api/push/subscribe', { method: 'DELETE', body: { endpoint } }),
  test: () => apiFetch('/api/push/test', { method: 'POST', schema: pushTestResponseSchema }),
}

export const notificationSettingsApi = {
  get: () => apiFetch('/api/settings/notifications', { schema: notificationSettingsSchema }),
  save: (body: NotificationSettings) =>
    apiFetch('/api/settings/notifications', { method: 'PUT', body, schema: notificationSettingsSchema }),
}
