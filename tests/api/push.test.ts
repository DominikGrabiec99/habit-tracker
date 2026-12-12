import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from 'cloudflare:workers'
import { DEFAULT_NOTIFICATION_SETTINGS } from '@/shared/notifications'
import { call, insertSubscription, makeSubscriber, makeVapid, resetDb, setupAccount, type TestSubscriber } from '../setup/helpers'

let cookie: string
let sub: TestSubscriber
let vapidEnv: Awaited<ReturnType<typeof makeVapid>>['env']
const ENDPOINT = 'https://fcm.googleapis.com/send/one'

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  sub = await makeSubscriber()
  vapidEnv = (await makeVapid()).env
})
afterEach(() => vi.unstubAllGlobals())

const subscribeBody = (overrides: Record<string, unknown> = {}) => ({
  endpoint: ENDPOINT,
  keys: { p256dh: sub.p256dh, auth: sub.auth },
  deviceName: 'iPhone · Safari',
  ...overrides,
})
const count = async () => (await env.DB.prepare('SELECT count(*) AS n FROM push_subscriptions').first<{ n: number }>())?.n

describe('POST/DELETE /api/push/subscribe', () => {
  it('requires a session (401)', async () => {
    expect((await call('/api/push/subscribe', { body: subscribeBody() })).status).toBe(401)
    expect((await call('/api/push/subscribe', { method: 'DELETE', body: { endpoint: ENDPOINT } })).status).toBe(401)
    expect((await call('/api/push')).status).toBe(401)
    expect((await call('/api/push/test', { method: 'POST' })).status).toBe(401)
  })

  it('saves a subscription, is idempotent per endpoint and lists devices', async () => {
    expect((await call('/api/push/subscribe', { cookie, body: subscribeBody() })).status).toBe(201)
    expect((await call('/api/push/subscribe', { cookie, body: subscribeBody({ deviceName: 'Nowa nazwa' }) })).status).toBe(201)
    expect(await count()).toBe(1)
    const state = (await (await call('/api/push', { cookie, env: vapidEnv })).json()) as {
      publicKey: string | null
      devices: { endpoint: string; deviceName: string }[]
    }
    expect(state.publicKey).toBe(vapidEnv.VAPID_PUBLIC_KEY)
    expect(state.devices).toMatchObject([{ endpoint: ENDPOINT, deviceName: 'Nowa nazwa' }])
  })

  it('reports publicKey null when VAPID is not configured', async () => {
    const state = (await (await call('/api/push', { cookie })).json()) as { publicKey: string | null }
    expect(state.publicKey).toBeNull()
  })

  it('validates the body (400)', async () => {
    for (const bad of [
      subscribeBody({ endpoint: 'http://insecure.example.test/x' }),
      subscribeBody({ endpoint: 'nie-url' }),
      subscribeBody({ endpoint: 'https://evil.example.com/x' }),
      subscribeBody({ endpoint: 'https://fcm.googleapis.com.evil.com/x' }),
      subscribeBody({ endpoint: 'https://169.254.169.254/latest' }),
      subscribeBody({ endpoint: 'https://fcm.googleapis.com@evil.com/x' }),
      subscribeBody({ endpoint: 'https://evil.com/?https://fcm.googleapis.com' }),
      subscribeBody({ endpoint: 'https://fcm.googleapis.com:8443/x' }),
      subscribeBody({ endpoint: 'https://localhost/x' }),
      subscribeBody({ keys: { p256dh: 'za krótki!', auth: sub.auth } }),
      subscribeBody({ keys: undefined }),
      subscribeBody({ deviceName: 'x'.repeat(61) }),
    ]) {
      const res = await call('/api/push/subscribe', { cookie, body: bad })
      expect(res.status).toBe(400)
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR')
    }
    expect(await count()).toBe(0)
  })

  it('DELETE removes the subscription (204) and validates the body', async () => {
    await insertSubscription(ENDPOINT, sub)
    expect((await call('/api/push/subscribe', { cookie, method: 'DELETE', body: {} })).status).toBe(400)
    expect((await call('/api/push/subscribe', { cookie, method: 'DELETE', body: { endpoint: ENDPOINT } })).status).toBe(204)
    expect(await count()).toBe(0)
  })
})

describe('limit subskrypcji', () => {
  it('returns 409 above 20 devices but allows refreshing an existing endpoint', async () => {
    for (let i = 0; i < 20; i++) await insertSubscription(`https://fcm.googleapis.com/send/${i}`, sub)
    const res = await call('/api/push/subscribe', { cookie, body: subscribeBody({ endpoint: 'https://fcm.googleapis.com/send/new' }) })
    expect(res.status).toBe(409)
    expect(await count()).toBe(20)
    expect((await call('/api/push/subscribe', { cookie, body: subscribeBody({ endpoint: 'https://fcm.googleapis.com/send/3' }) })).status).toBe(201)
    expect(await count()).toBe(20)
  })
})

describe('POST /api/push/test', () => {
  it('returns 503 without VAPID and 400 without subscriptions', async () => {
    expect((await call('/api/push/test', { cookie, method: 'POST' })).status).toBe(503)
    const res = await call('/api/push/test', { cookie, method: 'POST', env: vapidEnv })
    expect(res.status).toBe(400)
  })

  it('sends an encrypted notification to every device', async () => {
    await insertSubscription(ENDPOINT, sub)
    const fetchMock = vi.fn(async (..._args: unknown[]) => new Response(null, { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)
    const res = await call('/api/push/test', { cookie, method: 'POST', env: vapidEnv })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ sent: 1, failed: 0, removed: 0 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[0]).toBe(ENDPOINT)
    const row = await env.DB.prepare('SELECT last_success_at, failure_count FROM push_subscriptions').first<{ last_success_at: string | null; failure_count: number }>()
    expect(row?.last_success_at).not.toBeNull()
    expect(row?.failure_count).toBe(0)
  })

  it('removes the subscription when the push service answers 410 (and 404)', async () => {
    for (const status of [410, 404]) {
      await resetDb()
      cookie = await setupAccount()
      await insertSubscription(ENDPOINT, sub)
      vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status })))
      const res = await call('/api/push/test', { cookie, method: 'POST', env: vapidEnv })
      expect(await res.json()).toEqual({ sent: 0, failed: 0, removed: 1 })
      expect(await count()).toBe(0)
    }
  })

  it('counts failures (5xx) and keeps the subscription', async () => {
    await insertSubscription(ENDPOINT, sub)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })))
    const res = await call('/api/push/test', { cookie, method: 'POST', env: vapidEnv })
    expect(await res.json()).toEqual({ sent: 0, failed: 1, removed: 0 })
    const row = await env.DB.prepare('SELECT failure_count FROM push_subscriptions').first<{ failure_count: number }>()
    expect(row?.failure_count).toBe(1)
  })
})

describe('failure_count', () => {
  it('removes the subscription after 10 consecutive failures and resets the counter on success', async () => {
    await insertSubscription(ENDPOINT, sub)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })))
    for (let i = 0; i < 9; i++) await call('/api/push/test', { cookie, method: 'POST', env: vapidEnv })
    expect(await count()).toBe(1)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 201 })))
    await call('/api/push/test', { cookie, method: 'POST', env: vapidEnv })
    const row = await env.DB.prepare('SELECT failure_count FROM push_subscriptions').first<{ failure_count: number }>()
    expect(row?.failure_count).toBe(0)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })))
    for (let i = 0; i < 10; i++) await call('/api/push/test', { cookie, method: 'POST', env: vapidEnv })
    expect(await count()).toBe(0)
  })

  it('treats a 3xx answer as failed and does not follow redirects', async () => {
    await insertSubscription(ENDPOINT, sub)
    const fetchMock = vi.fn(async (..._a: unknown[]) => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } }))
    vi.stubGlobal('fetch', fetchMock)
    const res = await call('/api/push/test', { cookie, method: 'POST', env: vapidEnv })
    expect(await res.json()).toEqual({ sent: 0, failed: 1, removed: 0 })
    expect((fetchMock.mock.calls[0]?.[1] as { redirect?: string }).redirect).toBe('manual')
  })

  it('does not send to a legacy row with a disallowed host', async () => {
    await insertSubscription('https://evil.example.com/x', sub)
    const fetchMock = vi.fn(async (..._a: unknown[]) => new Response(null, { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)
    const res = await call('/api/push/test', { cookie, method: 'POST', env: vapidEnv })
    expect(await res.json()).toEqual({ sent: 0, failed: 1, removed: 0 })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('/api/settings/notifications', () => {
  it('requires a session (401)', async () => {
    expect((await call('/api/settings/notifications')).status).toBe(401)
    expect((await call('/api/settings/notifications', { method: 'PUT', body: DEFAULT_NOTIFICATION_SETTINGS })).status).toBe(401)
  })

  it('returns defaults (07:30 / 21:00 / 19:00), saves and returns the new values', async () => {
    expect(await (await call('/api/settings/notifications', { cookie })).json()).toEqual(DEFAULT_NOTIFICATION_SETTINGS)
    const next = {
      morning: { enabled: false, time: '06:45' },
      evening: { enabled: true, time: '22:00' },
      weekly: { enabled: true, time: '18:30' },
      habits: { enabled: false },
    }
    const put = await call('/api/settings/notifications', { cookie, method: 'PUT', body: next })
    expect(put.status).toBe(200)
    expect(await (await call('/api/settings/notifications', { cookie })).json()).toEqual(next)
  })

  it('validates time format and shape (400)', async () => {
    const bad = { ...DEFAULT_NOTIFICATION_SETTINGS, morning: { enabled: true, time: '25:00' } }
    const res = await call('/api/settings/notifications', { cookie, method: 'PUT', body: bad })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: { field: string } }).error.field).toBe('morning.time')
    expect((await call('/api/settings/notifications', { cookie, method: 'PUT', body: { morning: true } })).status).toBe(400)
  })
})
