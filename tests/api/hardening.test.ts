import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import { app } from '@/server/app'
import { call, resetDb, setupAccount, TEST_PASSWORD, TEST_SETUP_CODE, testEnv } from '../setup/helpers'

interface ErrBody {
  error: { code: string; message: string; field?: string }
}

const statuses = (rs: Response[]) => rs.map((r) => r.status)

describe('throttle is atomic under parallel requests', () => {
  beforeEach(resetDb)

  it('lets at most 5 wrong passwords through with 401, the rest get 429', async () => {
    await setupAccount()
    const rs = await Promise.all(
      Array.from({ length: 10 }, () => call('/api/auth/login', { body: { method: 'password', password: 'zle-haslo-zle' } })),
    )
    const s = statuses(rs)
    expect(s.filter((x) => x === 401).length).toBeLessThanOrEqual(5)
    expect(s.filter((x) => x === 429).length).toBeGreaterThanOrEqual(5)
    expect(s.every((x) => x === 401 || x === 429)).toBe(true)
    const row = await env.DB.prepare("SELECT failures FROM throttle WHERE key LIKE 'login:%'").first<{ failures: number }>()
    expect(row?.failures).toBe(5)
    const next = await call('/api/auth/login', { body: { method: 'password', password: TEST_PASSWORD } })
    expect(next.status).toBe(429)
    expect(next.headers.get('retry-after')).toBeTruthy()
  })

  it('lets at most 5 wrong setup codes through with 401, the rest get 429', async () => {
    const rs = await Promise.all(
      Array.from({ length: 10 }, () => call('/api/setup', { body: { setupCode: 'zly-kod-zly-kod', password: TEST_PASSWORD } })),
    )
    const s = statuses(rs)
    expect(s.filter((x) => x === 401).length).toBeLessThanOrEqual(5)
    expect(s.filter((x) => x === 429).length).toBeGreaterThanOrEqual(5)
    const next = await call('/api/setup', { body: { setupCode: TEST_SETUP_CODE, password: TEST_PASSWORD } })
    expect(next.status).toBe(429)
  })

  it('starts a new window after the lock expires', async () => {
    await setupAccount()
    for (let i = 0; i < 5; i++) await call('/api/auth/login', { body: { method: 'password', password: 'zle-haslo-zle' } })
    await env.DB.prepare("UPDATE throttle SET window_start = window_start - 1000000, locked_until = locked_until - 1000000 WHERE key LIKE 'login:%'").run()
    const res = await call('/api/auth/login', { body: { method: 'password', password: 'zle-haslo-zle' } })
    expect(res.status).toBe(401)
  })
})

const loginFrom = (ip: string, password = 'zle-haslo-zle') =>
  call('/api/auth/login', { body: { method: 'password', password }, headers: { 'cf-connecting-ip': ip } })

describe('throttle per IP and during a lock', () => {
  beforeEach(resetDb)

  it('does not write to throttle while the lock is active (row stays unchanged, Retry-After from the row)', async () => {
    await setupAccount()
    for (let i = 0; i < 5; i++) expect((await loginFrom('203.0.113.1')).status).toBe(401)
    const before = await env.DB.prepare("SELECT * FROM throttle WHERE key = 'login:203.0.113.1'").first()
    expect(before).toMatchObject({ failures: 5 })
    for (let i = 0; i < 3; i++) {
      const res = await loginFrom('203.0.113.1', TEST_PASSWORD)
      expect(res.status).toBe(429)
      expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(800)
    }
    expect(await env.DB.prepare("SELECT * FROM throttle WHERE key = 'login:203.0.113.1'").first()).toEqual(before)
  })

  it('locks one IP without blocking another', async () => {
    await setupAccount()
    for (let i = 0; i < 6; i++) await loginFrom('203.0.113.1')
    expect((await loginFrom('203.0.113.1', TEST_PASSWORD)).status).toBe(429)
    expect((await loginFrom('203.0.113.2', TEST_PASSWORD)).status).toBe(200)
  })

  it('treats IPv6 addresses of one /64 as one client', async () => {
    await setupAccount()
    for (let i = 0; i < 5; i++) await loginFrom(`2001:db8:1:2::${i + 1}`)
    expect((await loginFrom('2001:DB8:1:2:ffff::9', TEST_PASSWORD)).status).toBe(429)
    expect((await loginFrom('2001:db8:1:3::1', TEST_PASSWORD)).status).toBe(200)
    expect(await env.DB.prepare("SELECT key FROM throttle WHERE key = 'login:2001:0db8:0001:0002::/64'").first()).not.toBeNull()
  })

  it('rejects auth requests without CF-Connecting-IP in production (https), allows them locally', async () => {
    await setupAccount()
    const body = { method: 'password', password: TEST_PASSWORD }
    const prod = await call('/api/auth/login', { body, headers: { 'cf-connecting-ip': '' } })
    expect(prod.status).toBe(400)
    expect(((await prod.json()) as { error: { message: string } }).error.message).toMatch(/adres/)
    const local = await call('/api/auth/login', { body, headers: { 'cf-connecting-ip': '' }, env: { PUBLIC_ORIGIN: '' } })
    expect(local.status).toBe(200)
  })

  it('changing the password uses its own counter and does not reset the login counter', async () => {
    const cookie = await setupAccount()
    for (let i = 0; i < 3; i++) await loginFrom('203.0.113.7')
    const change = await call('/api/auth/password', {
      cookie,
      body: { currentPassword: TEST_PASSWORD, newPassword: 'nowe-haslo-12345' },
      headers: { 'cf-connecting-ip': '203.0.113.7' },
    })
    expect(change.status).toBe(200)
    const login = await env.DB.prepare("SELECT failures FROM throttle WHERE key = 'login:203.0.113.7'").first<{ failures: number }>()
    expect(login?.failures).toBe(3)
    expect(await env.DB.prepare("SELECT key FROM throttle WHERE key = 'password:203.0.113.7'").first()).toBeNull()
  })
})

describe('body size limit', () => {
  beforeEach(resetDb)

  it('rejects a chunked body without Content-Length over 16 KB with 413', async () => {
    const chunk = new TextEncoder().encode('x'.repeat(8 * 1024))
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < 4; i++) controller.enqueue(chunk)
        controller.close()
      },
    })
    const res = await app.request(
      'https://habit.test/api/auth/login',
      {
        method: 'POST',
        headers: { origin: 'https://habit.test', 'content-type': 'application/json', 'transfer-encoding': 'chunked' },
        body: stream,
        duplex: 'half',
      } as RequestInit,
      testEnv(),
    )
    expect(res.headers.get('content-length')).toBeNull()
    expect(res.status).toBe(413)
    expect(((await res.json()) as ErrBody).error.code).toBe('PAYLOAD_TOO_LARGE')
  })

  it('rejects bodies over 16 KB with 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await call('/api/auth/login', { body: { method: 'password', password: 'x'.repeat(20 * 1024) } })
    expect(res.status).toBe(413)
    const body = (await res.json()) as ErrBody
    expect(body.error.code).toBe('PAYLOAD_TOO_LARGE')
    expect(body.error.message).toMatch(/zbyt duże/)
  })

  it('accepts normal bodies', async () => {
    const res = await call('/api/auth/login', { body: { method: 'password', password: 'zle-haslo-zle' } })
    expect(res.status).not.toBe(413)
  })
})

describe('POST /api/auth/login/options challenge cap', () => {
  beforeEach(resetDb)

  it('returns 429 TOO_MANY_ATTEMPTS without writing once 20 challenges are active', async () => {
    for (let i = 0; i < 20; i++) expect((await call('/api/auth/login/options', { method: 'POST' })).status).toBe(200)
    const res = await call('/api/auth/login/options', { method: 'POST' })
    expect(res.status).toBe(429)
    expect(((await res.json()) as ErrBody).error.code).toBe('TOO_MANY_ATTEMPTS')
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM auth_challenges').first<{ n: number }>()
    expect(n?.n).toBe(20)
  })

  it('counts challenges per IP: one client at the limit does not block another', async () => {
    const options = (ip: string) => call('/api/auth/login/options', { method: 'POST', headers: { 'cf-connecting-ip': ip } })
    for (let i = 0; i < 20; i++) expect((await options('203.0.113.1')).status).toBe(200)
    expect((await options('203.0.113.1')).status).toBe(429)
    expect((await options('203.0.113.2')).status).toBe(200)
  })

  it('does not count expired challenges', async () => {
    const past = '2000-01-01T00:00:00.000Z'
    await env.DB.batch(
      Array.from({ length: 25 }, (_, i) =>
        env.DB.prepare('INSERT INTO auth_challenges (id, challenge, purpose, expires_at, ip) VALUES (?, ?, ?, ?, ?)').bind(`old${i}`, 'c', 'login', past, 'local'),
      ),
    )
    expect((await call('/api/auth/login/options', { method: 'POST' })).status).toBe(200)
  })
})
