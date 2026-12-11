import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import { call, resetDb, sessionCookieFrom, setupAccount } from '../setup/helpers'

/**
 * Programowy autentykator WebAuthn: ES256 (Web Crypto), attestation "none".
 * Pokrywa pozytywną ścieżkę rejestracji i logowania kluczem dostępu po stronie API.
 */

const RP_ID = 'habit.test'
const ORIGIN = 'https://habit.test'
const enc = new TextEncoder()

const b64url = (bytes: Uint8Array): string => {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const fromB64url = (s: string): Uint8Array => {
  const pad = s
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(s.length / 4) * 4, '=')
  return Uint8Array.from(atob(pad), (c) => c.charCodeAt(0))
}
const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}
const sha256 = async (data: Uint8Array): Promise<Uint8Array> => new Uint8Array(await crypto.subtle.digest('SHA-256', data))

// Minimalny CBOR (tylko to, czego potrzebujemy).
const cborHead = (major: number, n: number): Uint8Array => {
  if (n < 24) return Uint8Array.of((major << 5) | n)
  if (n < 256) return Uint8Array.of((major << 5) | 24, n)
  return Uint8Array.of((major << 5) | 25, n >> 8, n & 0xff)
}
const cInt = (n: number): Uint8Array => (n >= 0 ? cborHead(0, n) : cborHead(1, -1 - n))
const cBytes = (b: Uint8Array): Uint8Array => concat(cborHead(2, b.length), b)
const cText = (s: string): Uint8Array => concat(cborHead(3, s.length), enc.encode(s))
const cMap = (...pairs: Uint8Array[]): Uint8Array => concat(cborHead(5, pairs.length / 2), ...pairs)

class VirtualAuthenticator {
  readonly credentialId = crypto.getRandomValues(new Uint8Array(32))
  counter = 0
  private constructor(
    private readonly privateKey: CryptoKey,
    private readonly publicJwk: JsonWebKey,
  ) {}

  static async create(): Promise<VirtualAuthenticator> {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair
    return new VirtualAuthenticator(pair.privateKey, (await crypto.subtle.exportKey('jwk', pair.publicKey)) as JsonWebKey)
  }

  private async rpIdHash(): Promise<Uint8Array> {
    return sha256(enc.encode(RP_ID))
  }

  private clientData(type: string, challenge: string, origin = ORIGIN): Uint8Array {
    return enc.encode(JSON.stringify({ type, challenge, origin, crossOrigin: false }))
  }

  async register(challenge: string) {
    const x = fromB64url(this.publicJwk.x!)
    const y = fromB64url(this.publicJwk.y!)
    const cose = cMap(cInt(1), cInt(2), cInt(3), cInt(-7), cInt(-1), cInt(1), cInt(-2), cBytes(x), cInt(-3), cBytes(y))
    const flags = Uint8Array.of(0x01 | 0x04 | 0x40) // UP | UV | AT
    const attested = concat(
      new Uint8Array(16), // aaguid
      Uint8Array.of(this.credentialId.length >> 8, this.credentialId.length & 0xff),
      this.credentialId,
      cose,
    )
    const authData = concat(await this.rpIdHash(), flags, new Uint8Array(4), attested)
    const attestationObject = cMap(cText('fmt'), cText('none'), cText('attStmt'), cMap(), cText('authData'), cBytes(authData))
    const id = b64url(this.credentialId)
    return {
      id,
      rawId: id,
      type: 'public-key' as const,
      clientExtensionResults: {},
      response: {
        clientDataJSON: b64url(this.clientData('webauthn.create', challenge)),
        attestationObject: b64url(attestationObject),
        transports: ['internal'],
      },
    }
  }

  async authenticate(challenge: string, opts: { origin?: string; counter?: number } = {}) {
    this.counter = opts.counter ?? this.counter + 1
    const flags = Uint8Array.of(0x01 | 0x04)
    const counter = new Uint8Array(4)
    new DataView(counter.buffer).setUint32(0, this.counter)
    const authData = concat(await this.rpIdHash(), flags, counter)
    const clientDataJSON = this.clientData('webauthn.get', challenge, opts.origin)
    const signedData = concat(authData, await sha256(clientDataJSON))
    const raw = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, this.privateKey, signedData))
    // WebAuthn wymaga podpisu w DER; Web Crypto zwraca r||s (P1363).
    const der = p1363ToDer(raw)
    const id = b64url(this.credentialId)
    return {
      id,
      rawId: id,
      type: 'public-key' as const,
      clientExtensionResults: {},
      response: {
        clientDataJSON: b64url(clientDataJSON),
        authenticatorData: b64url(authData),
        signature: b64url(der),
      },
    }
  }
}

function p1363ToDer(sig: Uint8Array): Uint8Array {
  const int = (b: Uint8Array): Uint8Array => {
    let i = 0
    while (i < b.length - 1 && b[i] === 0) i++
    let v: Uint8Array = b.slice(i)
    if (v[0]! & 0x80) v = concat(Uint8Array.of(0), v)
    return concat(Uint8Array.of(0x02, v.length), v)
  }
  const body = concat(int(sig.slice(0, 32)), int(sig.slice(32)))
  return concat(Uint8Array.of(0x30, body.length), body)
}

interface OptionsBody {
  challengeId: string
  options: { challenge: string }
}

async function registerPasskey(cookie: string, auth: VirtualAuthenticator, deviceName = 'Wirtualny klucz') {
  const opts = (await (await call('/api/auth/passkeys/register/options', { method: 'POST', cookie })).json()) as OptionsBody
  const response = await auth.register(opts.options.challenge)
  return call('/api/auth/passkeys/register/verify', { body: { challengeId: opts.challengeId, response, deviceName }, cookie })
}

describe('passkey positive path (virtual ES256 authenticator)', () => {
  beforeEach(resetDb)

  it('registers a passkey and reports hasPasskey', async () => {
    const cookie = await setupAccount()
    const auth = await VirtualAuthenticator.create()
    const res = await registerPasskey(cookie, auth)
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ ok: true })

    const me = (await (await call('/api/auth/me', { cookie })).json()) as { hasPasskey: boolean }
    expect(me.hasPasskey).toBe(true)
    expect(await (await call('/api/setup/status')).json()).toEqual({ configured: true, hasPasskey: true })
  })

  it('logs in with the passkey, issues a session and bumps the counter', async () => {
    const cookie = await setupAccount()
    const auth = await VirtualAuthenticator.create()
    expect((await registerPasskey(cookie, auth)).status).toBe(201)

    const opts = (await (await call('/api/auth/login/options', { method: 'POST' })).json()) as OptionsBody & {
      options: { allowCredentials?: { id: string }[] }
    }
    expect(opts.options.allowCredentials?.map((c) => c.id)).toEqual([b64url(auth.credentialId)])

    const response = await auth.authenticate(opts.options.challenge, { counter: 7 })
    const login = await call('/api/auth/login', {
      body: { method: 'passkey', challengeId: opts.challengeId, response, deviceName: 'Telefon' },
    })
    expect(login.status).toBe(200)
    const newCookie = sessionCookieFrom(login)
    expect(newCookie).not.toBeNull()
    expect((await call('/api/auth/me', { cookie: newCookie! })).status).toBe(200)

    const row = await env.DB.prepare('SELECT counter, last_used_at FROM passkeys').first<{ counter: number; last_used_at: string | null }>()
    expect(row?.counter).toBe(7)
    expect(row?.last_used_at).toBeTruthy()
  })

  it('rejects a replayed challenge', async () => {
    const cookie = await setupAccount()
    const auth = await VirtualAuthenticator.create()
    await registerPasskey(cookie, auth)
    const opts = (await (await call('/api/auth/login/options', { method: 'POST' })).json()) as OptionsBody
    const response = await auth.authenticate(opts.options.challenge)
    const body = { method: 'passkey', challengeId: opts.challengeId, response }
    expect((await call('/api/auth/login', { body })).status).toBe(200)
    const again = await call('/api/auth/login', { body })
    expect(again.status).toBe(400)
    expect(((await again.json()) as { error: { code: string } }).error.code).toBe('CHALLENGE_EXPIRED')
  })

  it('rejects an assertion signed for a different origin', async () => {
    const cookie = await setupAccount()
    const auth = await VirtualAuthenticator.create()
    await registerPasskey(cookie, auth)
    const opts = (await (await call('/api/auth/login/options', { method: 'POST' })).json()) as OptionsBody
    const response = await auth.authenticate(opts.options.challenge, { origin: 'https://evil.test' })
    const res = await call('/api/auth/login', { body: { method: 'passkey', challengeId: opts.challengeId, response } })
    expect(res.status).toBe(401)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('PASSKEY_FAILED')
  })

  it('rejects an assertion with a wrong challenge', async () => {
    const cookie = await setupAccount()
    const auth = await VirtualAuthenticator.create()
    await registerPasskey(cookie, auth)
    const opts = (await (await call('/api/auth/login/options', { method: 'POST' })).json()) as OptionsBody
    const response = await auth.authenticate(b64url(crypto.getRandomValues(new Uint8Array(32))))
    const res = await call('/api/auth/login', { body: { method: 'passkey', challengeId: opts.challengeId, response } })
    expect(res.status).toBe(401)
  })

  it('passkey login is not throttled by failed password attempts', async () => {
    const cookie = await setupAccount()
    const auth = await VirtualAuthenticator.create()
    await registerPasskey(cookie, auth)
    for (let i = 0; i < 5; i++) await call('/api/auth/login', { body: { method: 'password', password: 'zle-haslo-zle-haslo' } })
    const opts = (await (await call('/api/auth/login/options', { method: 'POST' })).json()) as OptionsBody
    const response = await auth.authenticate(opts.options.challenge)
    expect((await call('/api/auth/login', { body: { method: 'passkey', challengeId: opts.challengeId, response } })).status).toBe(200)
  })
})
