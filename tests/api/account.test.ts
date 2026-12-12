import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import { call, resetDb, sessionCookieFrom, setupAccount, TEST_PASSWORD } from '../setup/helpers'

let cookie: string
const NEW_PASSWORD = 'nowe-bardzo-dlugie-haslo'

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
})

async function login(password: string): Promise<{ status: number; cookie: string | null }> {
  const res = await call('/api/auth/login', { body: { method: 'password', password, deviceName: 'Drugi telefon' } })
  return { status: res.status, cookie: sessionCookieFrom(res) }
}

interface Session {
  id: string
  deviceName: string | null
  current: boolean
}

const sessions = async (withCookie: string) => ((await (await call('/api/auth/sessions', { cookie: withCookie })).json()) as { items: Session[] }).items

describe('sessions', () => {
  it('requires a session', async () => {
    expect((await call('/api/auth/sessions')).status).toBe(401)
    expect((await call('/api/auth/sessions/revoke-others', { method: 'POST' })).status).toBe(401)
    expect((await call(`/api/auth/sessions/${'a'.repeat(64)}`, { method: 'DELETE' })).status).toBe(401)
  })

  it('lists sessions and marks the current one', async () => {
    const other = await login(TEST_PASSWORD)
    const items = await sessions(cookie)
    expect(items).toHaveLength(2)
    expect(items.filter((s) => s.current)).toHaveLength(1)
    expect(items.find((s) => !s.current)?.deviceName).toBe('Drugi telefon')
    expect(other.cookie).not.toBeNull()
  })

  it('revokes a single other session but not the current one', async () => {
    const other = await login(TEST_PASSWORD)
    const items = await sessions(cookie)
    const current = items.find((s) => s.current)
    const secondary = items.find((s) => !s.current)
    expect(current && secondary).toBeTruthy()

    const self = await call(`/api/auth/sessions/${current?.id}`, { method: 'DELETE', cookie })
    expect(self.status).toBe(400)

    expect((await call(`/api/auth/sessions/${secondary?.id}`, { method: 'DELETE', cookie })).status).toBe(204)
    expect((await call('/api/auth/me', { cookie: other.cookie ?? '' })).status).toBe(401)
    expect((await call('/api/auth/me', { cookie })).status).toBe(200)
    expect((await call(`/api/auth/sessions/${secondary?.id}`, { method: 'DELETE', cookie })).status).toBe(404)
    expect((await call('/api/auth/sessions/not-a-hash', { method: 'DELETE', cookie })).status).toBe(404)
  })

  it('revokes all other sessions', async () => {
    const a = await login(TEST_PASSWORD)
    const b = await login(TEST_PASSWORD)
    const res = await call('/api/auth/sessions/revoke-others', { method: 'POST', cookie })
    expect(await res.json()).toEqual({ revoked: 2 })
    expect((await call('/api/auth/me', { cookie: a.cookie ?? '' })).status).toBe(401)
    expect((await call('/api/auth/me', { cookie: b.cookie ?? '' })).status).toBe(401)
    expect((await call('/api/auth/me', { cookie })).status).toBe(200)
  })
})

describe('passkeys', () => {
  async function seedPasskey(id: string) {
    await env.DB.prepare('INSERT INTO passkeys (credential_id, public_key, counter, device_name, created_at) VALUES (?, ?, 0, ?, ?)')
      .bind(id, 'public-key-material', 'iPhone · Safari', '2026-12-01T00:00:00.000Z')
      .run()
  }

  it('requires a session', async () => {
    expect((await call('/api/auth/passkeys')).status).toBe(401)
    expect((await call('/api/auth/passkeys/abc', { method: 'DELETE' })).status).toBe(401)
  })

  it('lists passkeys without key material and deletes one', async () => {
    await seedPasskey('cred-1')
    const res = await call('/api/auth/passkeys', { cookie })
    const text = await res.text()
    expect(text).not.toContain('public-key-material')
    expect((JSON.parse(text) as { items: { credentialId: string; deviceName: string }[] }).items).toEqual([
      { credentialId: 'cred-1', deviceName: 'iPhone · Safari', createdAt: '2026-12-01T00:00:00.000Z', lastUsedAt: null },
    ])
    expect((await call('/api/auth/passkeys/cred-1', { method: 'DELETE', cookie })).status).toBe(204)
    expect((await call('/api/auth/passkeys/cred-1', { method: 'DELETE', cookie })).status).toBe(404)
    expect(((await (await call('/api/auth/me', { cookie })).json()) as { hasPasskey: boolean }).hasPasskey).toBe(false)
  })

  it('password login keeps working after deleting the last passkey', async () => {
    await seedPasskey('cred-2')
    await call('/api/auth/passkeys/cred-2', { method: 'DELETE', cookie })
    expect((await login(TEST_PASSWORD)).status).toBe(200)
  })
})

describe('POST /api/auth/password', () => {
  const change = (body: unknown, withCookie: string | null = cookie) => call('/api/auth/password', { body, cookie: withCookie ?? undefined })

  it('requires a session', async () => {
    expect((await change({ currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD }, null)).status).toBe(401)
  })

  it('validates input', async () => {
    for (const body of [
      {},
      { currentPassword: '', newPassword: NEW_PASSWORD },
      { currentPassword: TEST_PASSWORD, newPassword: 'krotkie' },
      { currentPassword: TEST_PASSWORD, newPassword: TEST_PASSWORD },
    ]) {
      const res = await change(body)
      expect(res.status, JSON.stringify(body)).toBe(400)
    }
  })

  it('rejects a wrong current password with the field name', async () => {
    const res = await change({ currentPassword: 'zle-haslo-zle-haslo', newPassword: NEW_PASSWORD })
    expect(res.status).toBe(401)
    expect(((await res.json()) as { error: { field: string; code: string } }).error).toMatchObject({ field: 'currentPassword', code: 'INVALID_CREDENTIALS' })
    expect((await call('/api/auth/me', { cookie })).status).toBe(200)
  })

  it('throttles repeated wrong current passwords', async () => {
    let last = 0
    for (let i = 0; i < 7; i++) last = (await change({ currentPassword: 'zle-haslo-zle-haslo', newPassword: NEW_PASSWORD })).status
    expect(last).toBe(429)
  })

  it('changes the password and revokes other sessions but keeps the current one', async () => {
    const other = await login(TEST_PASSWORD)
    const res = await change({ currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD })
    expect(res.status).toBe(200)
    expect(JSON.stringify(await res.json())).not.toContain(NEW_PASSWORD)

    expect((await call('/api/auth/me', { cookie })).status).toBe(200)
    expect((await call('/api/auth/me', { cookie: other.cookie ?? '' })).status).toBe(401)
    expect((await login(TEST_PASSWORD)).status).toBe(401)
    expect((await login(NEW_PASSWORD)).status).toBe(200)
  })
})
