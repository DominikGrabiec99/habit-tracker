import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import { call, resetDb, sessionCookieFrom, TEST_PASSWORD, TEST_SETUP_CODE } from '../setup/helpers'

const valid = { setupCode: TEST_SETUP_CODE, password: TEST_PASSWORD }

describe('GET /api/setup/status', () => {
  beforeEach(resetDb)

  it('reports an unconfigured instance without a session', async () => {
    const res = await call('/api/setup/status')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ configured: false, hasPasskey: false })
  })
})

describe('POST /api/setup', () => {
  beforeEach(resetDb)

  it('creates the account, a session cookie and stores only hashes', async () => {
    const res = await call('/api/setup', { body: { ...valid, deviceName: 'Telefon' } })
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ ok: true })

    const setCookie = res.headers.get('set-cookie') ?? ''
    expect(setCookie).toMatch(/ht_session=/)
    expect(setCookie).toMatch(/HttpOnly/i)
    expect(setCookie).toMatch(/SameSite=Lax/i)
    expect(setCookie).toMatch(/Max-Age=31536000/)
    expect(setCookie).toMatch(/Secure/i) // żądanie https

    const hash = await env.DB.prepare("SELECT value FROM settings WHERE key='password_hash'").first<{ value: string }>()
    expect(hash?.value).toMatch(/^pbkdf2-sha256\$50000\$/)
    expect(hash?.value).not.toContain(TEST_PASSWORD)

    const token = sessionCookieFrom(res)?.split('=')[1]
    const row = await env.DB.prepare('SELECT id, device_name FROM sessions').first<{ id: string; device_name: string }>()
    expect(row?.id).toHaveLength(64)
    expect(row?.id).not.toBe(token)
    expect(row?.device_name).toBe('Telefon')

    const status = await call('/api/setup/status')
    expect(await status.json()).toEqual({ configured: true, hasPasskey: false })
  })

  it('ignores surrounding whitespace in the typed or pasted setup code', async () => {
    const res = await call('/api/setup', { body: { ...valid, setupCode: `  ${TEST_SETUP_CODE}\n` } })
    expect(res.status).toBe(201)
  })

  it('returns 403 SETUP_DONE on every later call, even with an invalid body', async () => {
    await call('/api/setup', { body: valid })
    for (const body of [valid, { nonsense: true }]) {
      const res = await call('/api/setup', { body })
      expect(res.status).toBe(403)
      expect((await res.json()) as unknown).toEqual({ error: { code: 'SETUP_DONE', message: 'Konto jest już skonfigurowane.' } })
    }
  })

  it('returns 400 for a too short password with field', async () => {
    const res = await call('/api/setup', { body: { setupCode: TEST_SETUP_CODE, password: 'short' } })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'Hasło musi mieć co najmniej 12 znaków.', field: 'password' },
    })
  })

  it('returns 400 for non-JSON content type', async () => {
    const res = await call('/api/setup', { method: 'POST', headers: { 'content-type': 'text/plain' }, env: {} })
    expect(res.status).toBe(400)
  })

  it('rejects cross-origin form posts (CSRF) with 403', async () => {
    const res = await call('/api/setup', {
      method: 'POST',
      headers: { origin: 'https://evil.test', 'content-type': 'application/x-www-form-urlencoded' },
    })
    expect(res.status).toBe(403)
  })

  it('returns 401 INVALID_SETUP_CODE for a wrong code', async () => {
    const res = await call('/api/setup', { body: { ...valid, setupCode: 'wrong' } })
    expect(res.status).toBe(401)
    const body = (await res.json()) as { error: { code: string; field?: string } }
    expect(body.error).toMatchObject({ code: 'INVALID_SETUP_CODE', field: 'setupCode' })
  })

  it('returns 503 when SETUP_CODE is not configured', async () => {
    const res = await call('/api/setup', { body: valid, env: { SETUP_CODE: undefined } })
    expect(res.status).toBe(503)
    const body = (await res.json()) as { error: { code: string } }
    expect(body.error.code).toBe('SETUP_UNAVAILABLE')
  })

  it('locks after 5 wrong codes with 429 and Retry-After', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await call('/api/setup', { body: { ...valid, setupCode: 'wrong' } })).status).toBe(401)
    }
    const res = await call('/api/setup', { body: valid })
    expect(res.status).toBe(429)
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0)
    const body = (await res.json()) as { error: { code: string } }
    expect(body.error.code).toBe('TOO_MANY_ATTEMPTS')
  })

  it('does not leak the password in responses', async () => {
    const res = await call('/api/setup', { body: valid })
    expect(await res.text()).not.toContain(TEST_PASSWORD)
  })
})
