import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import { call, resetDb, sessionCookieFrom, setupAccount, TEST_PASSWORD } from '../setup/helpers'

interface ErrBody {
  error: { code: string; message: string; field?: string }
}

describe('POST /api/auth/login (password)', () => {
  beforeEach(resetDb)

  it('logs in with the right password and sets a cookie', async () => {
    await setupAccount()
    const res = await call('/api/auth/login', { body: { method: 'password', password: TEST_PASSWORD, deviceName: 'Laptop' } })
    expect(res.status).toBe(200)
    expect(sessionCookieFrom(res)).not.toBeNull()
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first<{ n: number }>()
    expect(count?.n).toBe(2)
  })

  it('rejects a wrong password with 401 and field', async () => {
    await setupAccount()
    const res = await call('/api/auth/login', { body: { method: 'password', password: 'zle-haslo-zle' } })
    expect(res.status).toBe(401)
    expect(((await res.json()) as ErrBody).error).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Nieprawidłowe hasło.',
      field: 'password',
    })
  })

  it('returns 400 for an invalid body', async () => {
    const res = await call('/api/auth/login', { body: { method: 'password' } })
    expect(res.status).toBe(400)
    expect(((await res.json()) as ErrBody).error.code).toBe('VALIDATION_ERROR')
  })

  it('throttles after 5 failures, and success resets the counter', async () => {
    await setupAccount()
    for (let i = 0; i < 4; i++) await call('/api/auth/login', { body: { method: 'password', password: 'bad' } })
    const ok = await call('/api/auth/login', { body: { method: 'password', password: TEST_PASSWORD } })
    expect(ok.status).toBe(200)
    const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM throttle WHERE key LIKE 'login:%'").first<{ n: number }>()
    expect(left?.n).toBe(0)

    for (let i = 0; i < 5; i++) expect((await call('/api/auth/login', { body: { method: 'password', password: 'bad' } })).status).toBe(401)
    const locked = await call('/api/auth/login', { body: { method: 'password', password: TEST_PASSWORD } })
    expect(locked.status).toBe(429)
    expect(locked.headers.get('retry-after')).toBeTruthy()
  })

  it('deletes expired sessions on successful login', async () => {
    await setupAccount()
    await env.DB.prepare(
      "INSERT INTO sessions (id, created_at, last_seen_at, expires_at) VALUES ('old', 'x', 'x', '2000-01-01T00:00:00.000Z')",
    ).run()
    await call('/api/auth/login', { body: { method: 'password', password: TEST_PASSWORD } })
    const old = await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions WHERE id='old'").first<{ n: number }>()
    expect(old?.n).toBe(0)
  })

  it('upgrades the hash when iterations differ', async () => {
    await setupAccount()
    const { hashPassword } = await import('@/server/lib/password')
    await env.DB.prepare("UPDATE settings SET value=? WHERE key='password_hash'")
      .bind(await hashPassword(TEST_PASSWORD, 10_000))
      .run()
    const res = await call('/api/auth/login', { body: { method: 'password', password: TEST_PASSWORD } })
    expect(res.status).toBe(200)
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key='password_hash'").first<{ value: string }>()
    expect(row?.value).toMatch(/^pbkdf2-sha256\$50000\$/)
  })
})

describe('session middleware', () => {
  beforeEach(resetDb)

  it('rejects requests without a session (401)', async () => {
    const res = await call('/api/auth/me')
    expect(res.status).toBe(401)
    expect(((await res.json()) as ErrBody).error).toEqual({ code: 'UNAUTHORIZED', message: 'Sesja wygasła. Zaloguj się ponownie.' })
  })

  it('rejects an unknown token and clears the cookie', async () => {
    const res = await call('/api/auth/me', { cookie: '__Host-ht_session=bogus' })
    expect(res.status).toBe(401)
    expect(res.headers.get('set-cookie')).toMatch(/ht_session=;/)
  })

  it('rejects an expired session', async () => {
    const cookie = await setupAccount()
    await env.DB.prepare('UPDATE sessions SET expires_at=?').bind('2000-01-01T00:00:00.000Z').run()
    expect((await call('/api/auth/me', { cookie })).status).toBe(401)
  })

  it('does not extend a fresh session (no write, no new cookie)', async () => {
    const cookie = await setupAccount()
    const before = await env.DB.prepare('SELECT expires_at, last_seen_at FROM sessions').first<{
      expires_at: string
      last_seen_at: string
    }>()
    const res = await call('/api/auth/me', { cookie })
    expect(res.status).toBe(200)
    expect(res.headers.get('set-cookie')).toBeNull()
    const after = await env.DB.prepare('SELECT expires_at, last_seen_at FROM sessions').first<{
      expires_at: string
      last_seen_at: string
    }>()
    expect(after).toEqual(before)
  })

  it('extends a session older than 24h once and re-sets the cookie', async () => {
    const cookie = await setupAccount()
    const stale = new Date(Date.now() - 25 * 3600 * 1000).toISOString()
    await env.DB.prepare('UPDATE sessions SET last_seen_at=?, expires_at=?')
      .bind(stale, new Date(Date.now() + 10 * 86400000).toISOString())
      .run()

    const res = await call('/api/auth/me', { cookie })
    expect(res.status).toBe(200)
    expect(res.headers.get('set-cookie')).toMatch(/ht_session=/)
    const row = await env.DB.prepare('SELECT expires_at, last_seen_at FROM sessions').first<{ expires_at: string; last_seen_at: string }>()
    expect(Date.parse(row!.expires_at)).toBeGreaterThan(Date.now() + 360 * 86400000)
    expect(Date.parse(row!.last_seen_at)).toBeGreaterThan(Date.now() - 60000)

    const again = await call('/api/auth/me', { cookie })
    expect(again.headers.get('set-cookie')).toBeNull()
  })
})

describe('GET /api/auth/me and POST /api/auth/logout', () => {
  beforeEach(resetDb)

  it('returns session info without ids or hashes', async () => {
    const cookie = await setupAccount()
    const res = await call('/api/auth/me', { cookie })
    expect(res.status).toBe(200)
    const body = (await res.json()) as Record<string, unknown>
    expect(body).toMatchObject({ authenticated: true, hasPasskey: false, session: { deviceName: null } })
    expect(JSON.stringify(body)).not.toMatch(/[0-9a-f]{64}/)
  })

  it('logout deletes the session and clears the cookie', async () => {
    const cookie = await setupAccount()
    const res = await call('/api/auth/logout', { method: 'POST', cookie })
    expect(res.status).toBe(204)
    expect(res.headers.get('set-cookie')).toMatch(/ht_session=;/)
    expect((await call('/api/auth/me', { cookie })).status).toBe(401)
  })

  it('logout requires a session', async () => {
    expect((await call('/api/auth/logout', { method: 'POST' })).status).toBe(401)
  })
})
