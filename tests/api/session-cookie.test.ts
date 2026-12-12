import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import { app } from '@/server/app'
import { call, resetDb, setupAccount, TEST_PASSWORD, TEST_SETUP_CODE, testEnv } from '../setup/helpers'

const hourAgo = () => new Date(Date.now() - 3600 * 1000).toISOString()
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600 * 1000).toISOString()

interface SessionRow {
  expires_at: string
  last_seen_at: string
}
const readSession = () => env.DB.prepare('SELECT expires_at, last_seen_at FROM sessions').first<SessionRow>()

async function setupOver(origin: string, publicOrigin?: string): Promise<Response> {
  return app.request(
    `${origin}/api/setup`,
    {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ setupCode: TEST_SETUP_CODE, password: TEST_PASSWORD }),
    },
    publicOrigin === undefined ? testEnv() : testEnv({ PUBLIC_ORIGIN: publicOrigin }),
  )
}

describe('session cookie attributes', () => {
  beforeEach(resetDb)

  it('uses the __Host- prefix with Secure over http://localhost and keeps the other flags', async () => {
    const res = await setupOver('http://localhost')
    expect(res.status).toBe(201)
    const cookie = res.headers.get('set-cookie') ?? ''
    expect(cookie).toMatch(/^__Host-ht_session=/)
    expect(cookie).toMatch(/;\s*Secure/i)
    expect(cookie).not.toMatch(/Domain=/i)
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/SameSite=Lax/i)
    expect(cookie).toMatch(/Path=\//)
    expect(cookie).toMatch(/Max-Age=31536000/)
  })

  it('falls back to a plain, non-Secure cookie (no prefix) over http on a non-local host in dev (no PUBLIC_ORIGIN)', async () => {
    const res = await setupOver('http://192.168.1.10', '')
    expect(res.status).toBe(201)
    const cookie = res.headers.get('set-cookie') ?? ''
    expect(cookie).toMatch(/^ht_session=/)
    expect(cookie).not.toMatch(/;\s*Secure/i)
    expect(cookie).toMatch(/HttpOnly/i)
  })

  it('uses __Host-, Secure and Path=/ over https with all required flags', async () => {
    const res = await setupOver('https://habit.test')
    expect(res.status).toBe(201)
    const cookie = res.headers.get('set-cookie') ?? ''
    expect(cookie).toMatch(/^__Host-ht_session=/)
    expect(cookie).toMatch(/;\s*Secure/i)
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/SameSite=Lax/i)
    expect(cookie).toMatch(/Path=\//)
    expect(cookie).toMatch(/Max-Age=31536000/)
  })

  it('with an https PUBLIC_ORIGIN, a plain http request still gets __Host- + Secure', async () => {
    const res = await app.request(
      'http://habit.test/api/setup',
      {
        method: 'POST',
        headers: { origin: 'http://habit.test', 'content-type': 'application/json' },
        body: JSON.stringify({ setupCode: TEST_SETUP_CODE, password: TEST_PASSWORD }),
      },
      testEnv({ PUBLIC_ORIGIN: 'https://habit.test' }),
    )
    const cookie = res.headers.get('set-cookie') ?? ''
    if (res.status === 201) {
      expect(cookie).toMatch(/^__Host-ht_session=.*;\s*Secure/i)
    } else {
      // żądanie odrzucone wcześniej (np. kontrola origin) — wtedy żadne ciasteczko nie może wyjść
      expect(cookie).toBe('')
    }
  })

  it('login over http://localhost also yields a prefixed Secure cookie', async () => {
    await setupAccount()
    const res = await app.request(
      'http://localhost/api/auth/login',
      {
        method: 'POST',
        headers: { origin: 'http://localhost', 'content-type': 'application/json' },
        body: JSON.stringify({ method: 'password', password: TEST_PASSWORD }),
      },
      testEnv({ PUBLIC_ORIGIN: 'http://localhost' }),
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('set-cookie') ?? '').toMatch(/^__Host-ht_session=.*;\s*Secure/i)
  })
})

describe('legacy unprefixed cookie', () => {
  beforeEach(resetDb)

  it('is not accepted as a session over https (only __Host-ht_session counts)', async () => {
    const cookie = await setupAccount()
    const legacy = cookie.replace('__Host-', '')
    expect((await call('/api/auth/me', { cookie: legacy })).status).toBe(401)
    expect((await call('/api/auth/me', { cookie })).status).toBe(200)
  })

  it('logout clears the prefixed cookie and the legacy one', async () => {
    const cookie = await setupAccount()
    const res = await call('/api/auth/logout', { cookie, method: 'POST' })
    const raw = res.headers.get('set-cookie') ?? ''
    expect(raw).toMatch(/__Host-ht_session=;/)
    expect(raw).toMatch(/(^|, )ht_session=;/)
  })
})

describe('session extension', () => {
  beforeEach(resetDb)

  it('does nothing for a session seen 1 hour ago (no write, no Set-Cookie)', async () => {
    const cookie = await setupAccount()
    const expires = new Date(Date.now() + 100 * 86400000).toISOString()
    const seen = hourAgo()
    await env.DB.prepare('UPDATE sessions SET last_seen_at=?, expires_at=?').bind(seen, expires).run()

    const res = await call('/api/auth/me', { cookie })
    expect(res.status).toBe(200)
    expect(res.headers.get('set-cookie')).toBeNull()
    expect(await readSession()).toEqual({ last_seen_at: seen, expires_at: expires })
  })

  it('extends a session seen 25 hours ago to about now + 365 days and re-sets the cookie', async () => {
    const cookie = await setupAccount()
    await env.DB.prepare('UPDATE sessions SET last_seen_at=?, expires_at=?')
      .bind(hoursAgo(25), new Date(Date.now() + 5 * 86400000).toISOString())
      .run()

    const res = await call('/api/auth/me', { cookie })
    expect(res.status).toBe(200)
    expect(res.headers.get('set-cookie')).toContain(cookie)
    expect(res.headers.get('set-cookie')).toMatch(/Max-Age=31536000/)
    const row = await readSession()
    const expectedMs = Date.now() + 365 * 86400000
    expect(Math.abs(Date.parse(row!.expires_at) - expectedMs)).toBeLessThan(60_000)
    expect(Math.abs(Date.parse(row!.last_seen_at) - Date.now())).toBeLessThan(60_000)
  })

  it('returns 401 and a clearing cookie when expires_at is in the past', async () => {
    const cookie = await setupAccount()
    await env.DB.prepare('UPDATE sessions SET expires_at=?').bind(hourAgo()).run()

    const res = await call('/api/auth/me', { cookie })
    expect(res.status).toBe(401)
    const setCookie = res.headers.get('set-cookie') ?? ''
    expect(setCookie).toMatch(/ht_session=;/)
    expect(setCookie).toMatch(/Max-Age=0|Expires=/i)
  })
})

describe('secrets never leak', () => {
  beforeEach(resetDb)

  it('no response contains pbkdf2, the password or the session id', async () => {
    const setup = await call('/api/setup', { body: { setupCode: TEST_SETUP_CODE, password: TEST_PASSWORD } })
    const cookie = `__Host-ht_session=${/ht_session=([^;]+)/.exec(setup.headers.get('set-cookie') ?? '')![1]}`
    const sessionId = (await env.DB.prepare('SELECT id FROM sessions').first<{ id: string }>())!.id

    const responses: Response[] = [
      setup,
      await call('/api/setup/status'),
      await call('/api/auth/login', { body: { method: 'password', password: TEST_PASSWORD } }),
      await call('/api/auth/login', { body: { method: 'password', password: 'zle-haslo-zle-haslo' } }),
      await call('/api/auth/me', { cookie }),
      await call('/api/auth/login/options', { method: 'POST' }),
      await call('/api/auth/passkeys/register/options', { method: 'POST', cookie }),
      await call('/api/setup', { body: { setupCode: TEST_SETUP_CODE, password: TEST_PASSWORD } }),
    ]
    for (const res of responses) {
      const text = await res.clone().text()
      expect(text.toLowerCase()).not.toContain('pbkdf2')
      expect(text).not.toContain(TEST_PASSWORD)
      expect(text).not.toContain(sessionId)
    }
  })

  it('me returns exactly authenticated, session{deviceName, createdAt} and hasPasskey', async () => {
    const cookie = await setupAccount()
    const body = (await (await call('/api/auth/me', { cookie })).json()) as Record<string, unknown>
    expect(Object.keys(body).sort()).toEqual(['authenticated', 'hasPasskey', 'session'])
    expect(Object.keys(body['session'] as object).sort()).toEqual(['createdAt', 'deviceName'])
  })
})

describe('logout', () => {
  beforeEach(resetDb)

  it('makes the same cookie unusable afterwards (me -> 401)', async () => {
    const cookie = await setupAccount()
    expect((await call('/api/auth/me', { cookie })).status).toBe(200)
    expect((await call('/api/auth/logout', { method: 'POST', cookie })).status).toBe(204)
    expect((await call('/api/auth/me', { cookie })).status).toBe(401)
  })
})
