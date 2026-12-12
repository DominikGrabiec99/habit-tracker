import type { BatchItem } from 'drizzle-orm/batch'
import { buildPushPayload } from '@block65/webcrypto-web-push'
import type { Db } from '@/db/client'
import { deleteExhaustedSubscriptionsQuery, deleteSubscriptionQuery, markPushFailureQuery, markPushSuccessQuery } from '@/db/queries/push'
import type { PushSubscriptionRow } from '@/db/schema'
import { isAllowedPushEndpoint } from '@/shared/schemas/push'
import { nowIso } from '@/shared/date'
import type { PushPayload } from '@/shared/notifications'
import type { Env } from '../env'

export interface VapidConfig {
  subject: string
  publicKey: string
  privateKey: string
}

/** Konfiguracja VAPID z env albo `null`, gdy brakuje któregokolwiek elementu. */
export function vapidFromEnv(env: Pick<Env, 'VAPID_PUBLIC_KEY' | 'VAPID_PRIVATE_KEY' | 'VAPID_SUBJECT'>): VapidConfig | null {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = env
  if (!publicKey || !privateKey || !subject) return null
  return { publicKey, privateKey, subject }
}

export interface SendResult {
  sent: number
  failed: number
  removed: number
}

export type PushOutcome = 'sent' | 'failed' | 'removed'

/** Szyfruje (aes128gcm, RFC 8291), podpisuje (VAPID ES256) i wysyła jedno powiadomienie. */
export async function deliver(sub: PushSubscriptionRow, payload: PushPayload, vapid: VapidConfig): Promise<PushOutcome> {
  // Obrona w głąb: stare wiersze mogły powstać przed wprowadzeniem allowlisty hostów.
  if (!isAllowedPushEndpoint(sub.endpoint)) return 'failed'
  try {
    const request = await buildPushPayload(
      { data: payload, options: { ttl: 60 * 60, urgency: 'normal' } },
      { endpoint: sub.endpoint, expirationTime: null, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      vapid,
    )
    const res = await fetch(sub.endpoint, { method: 'POST', headers: request.headers, body: request.body, redirect: 'manual' })
    // Przekierowania (3xx) nie są śledzone — to mogłoby posłużyć do SSRF.
    if (res.ok) return 'sent'
    // 404/410 = subskrypcja nie istnieje już w usłudze push.
    if (res.status === 404 || res.status === 410) return 'removed'
    return 'failed'
  } catch {
    return 'failed'
  }
}

/**
 * Wysyła powiadomienia na listę subskrypcji. Zmiany stanu (sukces / porażka / usunięcie) są kolejkowane
 * i zapisywane jednym `db.batch()` w `flush()` — wywołaj je po ostatnim `send`.
 * Usunięte subskrypcje są pomijane w kolejnych wywołaniach tego samego przebiegu.
 */
export function createSender(db: Db, vapid: VapidConfig, subscriptions: PushSubscriptionRow[]) {
  const gone = new Set<string>()
  const failed = new Set<string>()
  const ops: BatchItem<'sqlite'>[] = []
  async function send(payload: PushPayload): Promise<SendResult> {
    const result: SendResult = { sent: 0, failed: 0, removed: 0 }
    for (const sub of subscriptions) {
      if (gone.has(sub.endpoint)) continue
      const outcome = await deliver(sub, payload, vapid)
      if (outcome === 'sent') {
        result.sent++
        ops.push(markPushSuccessQuery(db, sub.endpoint, nowIso()))
      } else if (outcome === 'removed') {
        result.removed++
        gone.add(sub.endpoint)
        ops.push(deleteSubscriptionQuery(db, sub.endpoint))
      } else {
        result.failed++
        failed.add(sub.endpoint)
        ops.push(markPushFailureQuery(db, sub.endpoint))
      }
    }
    return result
  }
  send.flush = async (): Promise<void> => {
    if (ops.length === 0) return
    const stillThere = [...failed].filter((e) => !gone.has(e))
    const batch = [...ops, ...(stillThere.length > 0 ? [deleteExhaustedSubscriptionsQuery(db, stillThere)] : [])]
    ops.length = 0
    failed.clear()
    await db.batch(batch as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]])
  }
  return send
}
