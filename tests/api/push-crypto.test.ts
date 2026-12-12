import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PushSubscriptionRow } from '@/db/schema'
import { deliver, vapidFromEnv } from '@/server/push/send'
import { decryptPush, makeSubscriber, makeVapid, type TestSubscriber } from '../setup/helpers'

afterEach(() => vi.unstubAllGlobals())

const enc = new TextEncoder()

function row(endpoint: string, sub: TestSubscriber): PushSubscriptionRow {
  return { endpoint, p256dh: sub.p256dh, auth: sub.auth, deviceName: null, createdAt: '2026-12-01T00:00:00.000Z', lastSuccessAt: null, failureCount: 0 }
}

describe('web push: szyfrowanie i podpis', () => {
  it('payload jest szyfrowany aes128gcm (round-trip), JWT VAPID ma poprawny podpis ES256', async () => {
    const vapid = await makeVapid()
    const sub = await makeSubscriber()
    const fetchMock = vi.fn(async (..._args: unknown[]) => new Response(null, { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)
    const config = vapidFromEnv(vapid.env)
    if (!config) throw new Error('vapid')
    const payload = { title: 'Habit Tracker', body: 'Czytanie — czas na nawyk', url: '/today' }

    const outcome = await deliver(row('https://fcm.googleapis.com/send/abc', sub), payload, config)
    expect(outcome).toBe('sent')

    const [url, init] = fetchMock.mock.calls[0] as [string, { method: string; headers: Record<string, string>; body: Uint8Array }]
    expect(url).toBe('https://fcm.googleapis.com/send/abc')
    expect(init.method.toUpperCase()).toBe('POST')
    expect(init.headers['content-encoding']).toBe('aes128gcm')
    expect(JSON.parse(await decryptPush(init.body, sub))).toEqual(payload)

    const auth = init.headers['authorization'] ?? ''
    const match = /^vapid t=([^,]+), k=(.+)$/.exec(auth)
    expect(match?.[2]).toBe(vapid.env.VAPID_PUBLIC_KEY)
    const [h, p, sig] = (match?.[1] ?? '').split('.')
    const claims = JSON.parse(atob((p ?? '').replace(/-/g, '+').replace(/_/g, '/'))) as { aud: string; sub: string; exp: number }
    expect(claims.aud).toBe('https://fcm.googleapis.com')
    expect(claims.sub).toBe('mailto:test@habit.test')
    expect(claims.exp).toBeGreaterThan(Date.now() / 1000)
    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      vapid.publicKey,
      Buffer.from(sig ?? '', 'base64url'),
      enc.encode(`${h}.${p}`),
    )
    expect(valid).toBe(true)
  })

  it('mapuje odpowiedzi usługi push: 404/410 → removed, 500 i błąd sieci → failed', async () => {
    const vapid = await makeVapid()
    const sub = await makeSubscriber()
    const config = vapidFromEnv(vapid.env)
    if (!config) throw new Error('vapid')
    const r = row('https://fcm.googleapis.com/x', sub)
    const payload = { title: 't', body: 'b', url: '/today' }
    for (const [status, expected] of [[404, 'removed'], [410, 'removed'], [500, 'failed'], [201, 'sent']] as const) {
      vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status })))
      expect(await deliver(r, payload, config)).toBe(expected)
    }
    vi.stubGlobal('fetch', vi.fn(() => {
        throw new TypeError('network')
      }))
    expect(await deliver(r, payload, config)).toBe('failed')
  })

  it('vapidFromEnv zwraca null, gdy brakuje któregoś elementu', () => {
    expect(vapidFromEnv({})).toBeNull()
    expect(vapidFromEnv({ VAPID_PUBLIC_KEY: 'a', VAPID_PRIVATE_KEY: 'b' })).toBeNull()
  })
})
