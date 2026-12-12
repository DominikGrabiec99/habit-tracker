import { z } from 'zod'
import { deviceNameSchema } from './common'

const PUSH_HOST_SUFFIXES = ['.push.apple.com', '.notify.windows.com']
const PUSH_HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com']

/** Czy host należy do znanej usługi push (ochrona przed SSRF). */
export function isAllowedPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint)
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return false
    const host = u.hostname.toLowerCase()
    return PUSH_HOSTS.includes(host) || PUSH_HOST_SUFFIXES.some((s) => host.endsWith(s))
  } catch {
    return false
  }
}

const base64Url = z.string().min(8).max(200).regex(/^[A-Za-z0-9_-]+={0,2}$/, 'Nieprawidłowy klucz subskrypcji.')

export const pushSubscribeSchema = z.object({
  endpoint: z.url('Nieprawidłowy adres subskrypcji.').max(2048).startsWith('https://', 'Adres subskrypcji musi używać HTTPS.')
    .refine(isAllowedPushEndpoint, 'Adres subskrypcji nie należy do obsługiwanej usługi push.'),
  keys: z.object({ p256dh: base64Url, auth: base64Url }),
  deviceName: deviceNameSchema,
})
export type PushSubscribeInput = z.infer<typeof pushSubscribeSchema>

export const pushUnsubscribeSchema = z.object({ endpoint: z.string().min(1).max(2048) })

export const pushDeviceSchema = z.object({
  endpoint: z.string(),
  deviceName: z.string().nullable(),
  createdAt: z.string(),
  lastSuccessAt: z.string().nullable(),
})
export type PushDevice = z.infer<typeof pushDeviceSchema>

export const pushStateResponseSchema = z.object({
  /** Klucz VAPID (publiczny); `null` = serwer nie ma skonfigurowanych powiadomień. */
  publicKey: z.string().nullable(),
  devices: z.array(pushDeviceSchema),
})
export type PushStateResponse = z.infer<typeof pushStateResponseSchema>

export const pushTestResponseSchema = z.object({ sent: z.number().int(), failed: z.number().int(), removed: z.number().int() })
export type PushTestResponse = z.infer<typeof pushTestResponseSchema>
