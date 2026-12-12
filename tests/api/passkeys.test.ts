import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import { app } from '@/server/app'
import { call, resetDb, setupAccount, testEnv } from '../setup/helpers'

interface OptionsBody {
  challengeId: string
  options: { challenge: string; rp?: { id: string; name: string }; rpId?: string; user?: { name: string; displayName: string } }
}

const fakeRegistration = {
  id: 'abc',
  rawId: 'abc',
  type: 'public-key',
  clientExtensionResults: {},
  response: { clientDataJSON: 'e30', attestationObject: 'e30' },
}
const fakeAuthentication = {
  id: 'abc',
  rawId: 'abc',
  type: 'public-key',
  clientExtensionResults: {},
  response: { clientDataJSON: 'e30', authenticatorData: 'e30', signature: 'e30' },
}

describe('passkey registration', () => {
  beforeEach(resetDb)

  it('requires a session for options and verify', async () => {
    expect((await call('/api/auth/passkeys/register/options', { method: 'POST' })).status).toBe(401)
    expect((await call('/api/auth/passkeys/register/verify', { body: {} })).status).toBe(401)
  })

  it('issues options bound to the request hostname and stores a challenge', async () => {
    const cookie = await setupAccount()
    const res = await call('/api/auth/passkeys/register/options', { method: 'POST', cookie })
    expect(res.status).toBe(200)
    const body = (await res.json()) as OptionsBody
    expect(body.options.rp).toMatchObject({ id: 'habit.test', name: 'Habit Tracker' })
    expect(body.options.user).toMatchObject({ name: 'owner', displayName: 'Właściciel' })
    const row = await env.DB.prepare('SELECT purpose, challenge FROM auth_challenges WHERE id=?')
      .bind(body.challengeId)
      .first<{ purpose: string; challenge: string }>()
    expect(row).toEqual({ purpose: 'register', challenge: body.options.challenge })
  })

  it('pins rpID and origin to PUBLIC_ORIGIN, not to the request host', async () => {
    const cookie = await setupAccount()
    const res = await call('/api/auth/passkeys/register/options', { method: 'POST', cookie, env: { PUBLIC_ORIGIN: 'https://app.example.com' } })
    expect(res.status).toBe(200)
    expect(((await res.json()) as OptionsBody).options.rp).toMatchObject({ id: 'app.example.com' })
  })

  it('fails with 500 when PUBLIC_ORIGIN is empty on a non-local host (no fallback to Host)', async () => {
    const cookie = await setupAccount()
    const res = await call('/api/auth/passkeys/register/options', { method: 'POST', cookie, env: { PUBLIC_ORIGIN: '' } })
    expect(res.status).toBe(500)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('INTERNAL')
  })

  it('falls back to the request URL for localhost when PUBLIC_ORIGIN is empty', async () => {
    const cookie = await setupAccount()
    const res = await app.request(
      'http://localhost/api/auth/passkeys/register/options',
      { method: 'POST', headers: { origin: 'http://localhost', cookie } },
      testEnv({ PUBLIC_ORIGIN: '' }),
    )
    expect(res.status).toBe(200)
    expect(((await res.json()) as OptionsBody).options.rp).toMatchObject({ id: 'localhost' })
  })

  it('returns 400 VALIDATION_ERROR for a malformed body', async () => {
    const cookie = await setupAccount()
    const res = await call('/api/auth/passkeys/register/verify', { body: { challengeId: 'x' }, cookie })
    expect(res.status).toBe(400)
  })

  it('returns 400 CHALLENGE_EXPIRED for an unknown challenge', async () => {
    const cookie = await setupAccount()
    const res = await call('/api/auth/passkeys/register/verify', { body: { challengeId: 'nope', response: fakeRegistration }, cookie })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('CHALLENGE_EXPIRED')
  })

  it('consumes the challenge once and rejects a bogus attestation', async () => {
    const cookie = await setupAccount()
    const opts = (await (await call('/api/auth/passkeys/register/options', { method: 'POST', cookie })).json()) as OptionsBody
    const res = await call('/api/auth/passkeys/register/verify', {
      body: { challengeId: opts.challengeId, response: fakeRegistration },
      cookie,
    })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('PASSKEY_FAILED')
    const again = await call('/api/auth/passkeys/register/verify', {
      body: { challengeId: opts.challengeId, response: fakeRegistration },
      cookie,
    })
    expect(((await again.json()) as { error: { code: string } }).error.code).toBe('CHALLENGE_EXPIRED')
  })

  it('treats expired challenges as missing', async () => {
    const cookie = await setupAccount()
    await env.DB.prepare(
      "INSERT INTO auth_challenges (id, challenge, purpose, expires_at) VALUES ('old','c','register','2000-01-01T00:00:00.000Z')",
    ).run()
    const res = await call('/api/auth/passkeys/register/verify', { body: { challengeId: 'old', response: fakeRegistration }, cookie })
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('CHALLENGE_EXPIRED')
  })
})

describe('passkey login', () => {
  beforeEach(resetDb)

  it('login/options is public and returns a challenge', async () => {
    const res = await call('/api/auth/login/options', { method: 'POST' })
    expect(res.status).toBe(200)
    const body = (await res.json()) as OptionsBody
    expect(body.challengeId).toBeTruthy()
    expect(body.options.challenge).toBeTruthy()
  })

  it('rejects an unknown challenge with 400', async () => {
    const res = await call('/api/auth/login', { body: { method: 'passkey', challengeId: 'nope', response: fakeAuthentication } })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('CHALLENGE_EXPIRED')
  })

  it('rejects an unknown credential with 401 PASSKEY_FAILED', async () => {
    const opts = (await (await call('/api/auth/login/options', { method: 'POST' })).json()) as OptionsBody
    const res = await call('/api/auth/login', { body: { method: 'passkey', challengeId: opts.challengeId, response: fakeAuthentication } })
    expect(res.status).toBe(401)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('PASSKEY_FAILED')
  })

  it('rejects a malformed passkey login body with 400', async () => {
    const res = await call('/api/auth/login', { body: { method: 'passkey', challengeId: 'x', response: { id: 'x' } } })
    expect(res.status).toBe(400)
  })
})
