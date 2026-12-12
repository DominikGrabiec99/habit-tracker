/** Pomocnicze funkcje przeglądarki dla Web Push (wykrywanie wsparcia, zgoda, subskrypcja). */
import { isStandalone } from '@/client/lib/standalone'

export type PushSupport = 'supported' | 'unsupported' | 'needs-install'

export function isIos(ua: string = navigator.userAgent): boolean {
  return /iPhone|iPad|iPod/.test(ua)
}

/** iOS dopuszcza push tylko w zainstalowanej PWA (tryb standalone). */
export function pushSupport(): PushSupport {
  if (isIos() && !isStandalone()) return 'needs-install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return 'supported'
}

export type PermissionState = 'granted' | 'denied' | 'default'

export function currentPermission(): PermissionState {
  return 'Notification' in window ? Notification.permission : 'denied'
}

export function urlBase64ToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = base64Url.padEnd(base64Url.length + ((4 - (base64Url.length % 4)) % 4), '=').replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(padded)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/** Endpoint subskrypcji tej przeglądarki albo `null`. */
export async function getLocalEndpoint(): Promise<string | null> {
  if (pushSupport() !== 'supported') return null
  const registration = await navigator.serviceWorker.ready
  return (await registration.pushManager.getSubscription())?.endpoint ?? null
}

export interface LocalSubscription {
  endpoint: string
  keys: { p256dh: string; auth: string }
  unsubscribe: () => Promise<boolean>
}

/** Prosi o zgodę (wywołuj WYŁĄCZNIE po kliknięciu) i tworzy subskrypcję push. */
export async function subscribeThisDevice(publicKey: string): Promise<{ permission: PermissionState; subscription: LocalSubscription | null }> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return { permission, subscription: null }
  const registration = await navigator.serviceWorker.ready
  const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) })
  const json = sub.toJSON()
  const p256dh = json.keys?.['p256dh']
  const auth = json.keys?.['auth']
  if (!json.endpoint || !p256dh || !auth) {
    await sub.unsubscribe()
    throw new Error('Przeglądarka zwróciła niepełną subskrypcję.')
  }
  return { permission, subscription: { endpoint: json.endpoint, keys: { p256dh, auth }, unsubscribe: () => sub.unsubscribe() } }
}

export async function unsubscribeThisDevice(): Promise<void> {
  const registration = await navigator.serviceWorker.ready
  await (await registration.pushManager.getSubscription())?.unsubscribe()
}
