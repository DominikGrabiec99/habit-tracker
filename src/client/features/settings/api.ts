import { z } from 'zod'
import { apiFetch } from '@/client/lib/api'
import { passkeysResponseSchema, revokedResponseSchema, sessionsResponseSchema, type ChangePasswordRequest } from '@/shared/schemas/auth'
import { notificationSettingsSchema, type NotificationSettings } from '@/shared/notifications'
import { icsLinkResponseSchema } from '@/shared/schemas/calendar'
import { pushStateResponseSchema, pushTestResponseSchema, type PushSubscribeInput } from '@/shared/schemas/push'

const okSchema = z.object({ ok: z.literal(true) })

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

export const sessionsApi = {
  list: () => apiFetch('/api/auth/sessions', { schema: sessionsResponseSchema }),
  revoke: (id: string) => apiFetch(`/api/auth/sessions/${id}`, { method: 'DELETE' }),
  revokeOthers: () => apiFetch('/api/auth/sessions/revoke-others', { method: 'POST', schema: revokedResponseSchema }),
}

export const passkeysApi = {
  list: () => apiFetch('/api/auth/passkeys', { schema: passkeysResponseSchema }),
  remove: (credentialId: string) => apiFetch(`/api/auth/passkeys/${encodeURIComponent(credentialId)}`, { method: 'DELETE' }),
}

export const passwordApi = {
  change: (body: ChangePasswordRequest) => apiFetch('/api/auth/password', { method: 'POST', body, schema: okSchema }),
}
