import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import { call, resetDb, setupAccount, TEST_PASSWORD, TEST_SETUP_CODE } from '../setup/helpers'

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
    const row = await env.DB.prepare("SELECT failures FROM throttle WHERE key='login'").first<{ failures: number }>()
    expect(row?.failures).toBeGreaterThanOrEqual(5)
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
    await env.DB.prepare("UPDATE throttle SET window_start = window_start - 1000000, locked_until = locked_until - 1000000 WHERE key='login'").run()
    const res = await call('/api/auth/login', { body: { method: 'password', password: 'zle-haslo-zle' } })
    expect(res.status).toBe(401)
  })
})

describe('body size limit', () => {
  beforeEach(resetDb)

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

  it('does not count expired challenges', async () => {
    const past = '2000-01-01T00:00:00.000Z'
    await env.DB.batch(
      Array.from({ length: 25 }, (_, i) =>
        env.DB.prepare('INSERT INTO auth_challenges (id, challenge, purpose, expires_at) VALUES (?, ?, ?, ?)').bind(`old${i}`, 'c', 'login', past),
      ),
    )
    expect((await call('/api/auth/login/options', { method: 'POST' })).status).toBe(200)
  })
})
