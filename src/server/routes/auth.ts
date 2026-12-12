import { Hono } from 'hono'
import { getDb } from '@/db/client'
import { consumeChallenge, deleteExpiredChallengesQuery, insertChallengeIfRoom, insertChallengeQuery } from '@/db/queries/challenges'
import {
  anyPasskeyQuery,
  deletePasskeyQuery,
  findPasskey,
  insertPasskeyQuery,
  listPasskeysQuery,
  passkeyListQuery,
  updatePasskeyUsageQuery,
} from '@/db/queries/passkeys'
import {
  deleteExpiredSessionsQuery,
  deleteSessionQuery,
  listSessionsQuery,
  revokeOtherSessionsQuery,
  revokeSessionQuery,
} from '@/db/queries/sessions'
import { getSettings, settingsQuery, upsertSettingQuery } from '@/db/queries/settings'
import { ERROR_CODES } from '@/shared/api-error'
import { nowIso } from '@/shared/date'
import { changePasswordRequestSchema, loginRequestSchema, type Me } from '@/shared/schemas/auth'
import { registerPasskeyVerifySchema } from '@/shared/schemas/webauthn'
import type { AppEnv } from '../env'
import { bytesToBase64Url, randomToken, sha256Hex } from '../lib/crypto'
import { clearSessionCookie, readSessionCookie, setSessionCookie } from '../lib/cookies'
import { hashPassword, verifyPassword } from '../lib/password'
import { buildSession } from '../lib/session'
import { clientIp } from '../lib/clientIp'
import { loginKey, reserveAttempt, resetThrottleQuery, staleThrottleQuery } from '../lib/throttle'
import {
  authenticationOptions,
  CHALLENGE_TTL_MS,
  getRpInfo,
  registrationOptions,
  verifyAuthentication,
  verifyRegistration,
} from '../lib/webauthn'
import { AppError, parseJson } from '../middleware/errors'

export const authRoutes = new Hono<AppEnv>()

const passkeyFailed = () => new AppError(401, ERROR_CODES.PASSKEY_FAILED, 'Nie udało się zweryfikować klucza dostępu.')
const challengeExpired = () => new AppError(400, ERROR_CODES.CHALLENGE_EXPIRED, 'Żądanie wygasło. Spróbuj ponownie.')

authRoutes.post('/login/options', async (c) => {
  const db = getDb(c.env.DB)
  const now = nowIso()
  const [passkeys] = await db.batch([listPasskeysQuery(db), deleteExpiredChallengesQuery(db, now)])
  const options = await authenticationOptions(getRpInfo(c), passkeys)
  const challengeId = randomToken(16)
  // Endpoint publiczny: limit aktywnych wyzwań per IP, żeby nie dało się zapchać tabeli (i żeby jeden klient nie blokował właściciela).
  const stored = await insertChallengeIfRoom(
    db,
    {
      id: challengeId,
      challenge: options.challenge,
      purpose: 'login',
      expiresAt: new Date(Date.parse(now) + CHALLENGE_TTL_MS).toISOString(),
    },
    now,
    clientIp(c),
  )
  if (!stored) {
    throw new AppError(429, ERROR_CODES.TOO_MANY_ATTEMPTS, 'Zbyt wiele żądań. Spróbuj ponownie za chwilę.', undefined, {
      'Retry-After': String(Math.ceil(CHALLENGE_TTL_MS / 1000)),
    })
  }
  return c.json({ challengeId, options })
})

authRoutes.post('/login', async (c) => {
  const db = getDb(c.env.DB)
  const input = await parseJson(c, loginRequestSchema)
  const now = nowIso()

  if (input.method === 'password') {
    const nowMs = Date.now()
    // Atomowa rezerwacja próby przed PBKDF2 — równoległe żądania nie obejdą limitu.
    await reserveAttempt(db, loginKey(clientIp(c)), nowMs)
    const settings = await getSettings(db, ['password_hash'])

    const stored = settings['password_hash']
    const result = stored ? await verifyPassword(input.password, stored) : { valid: false, needsRehash: false }
    if (!stored || !result.valid) {
      throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, 'Nieprawidłowe hasło.', 'password')
    }

    const session = await buildSession(db, input.deviceName ?? null, now)
    const rehash = result.needsRehash ? [upsertSettingQuery(db, 'password_hash', await hashPassword(input.password), now)] : []
    await db.batch([session.query, deleteExpiredSessionsQuery(db, now), resetThrottleQuery(db, loginKey(clientIp(c))), staleThrottleQuery(db, nowMs), ...rehash])
    setSessionCookie(c, session.token)
    return c.json({ ok: true })
  }

  // passkey
  const challenge = await consumeChallenge(db, input.challengeId, 'login', now)
  if (!challenge) throw challengeExpired()
  const credential = await findPasskey(db, input.response.id)
  if (!credential) throw passkeyFailed()

  const verification = await verifyAuthentication(input.response, challenge, getRpInfo(c), {
    credentialId: credential.credentialId,
    publicKey: credential.publicKey,
    counter: credential.counter,
    transports: credential.transports,
  })
  if (!verification?.verified) throw passkeyFailed()

  const session = await buildSession(db, input.deviceName ?? null, now)
  await db.batch([
    updatePasskeyUsageQuery(db, credential.credentialId, verification.authenticationInfo.newCounter, now),
    session.query,
    deleteExpiredSessionsQuery(db, now),
  ])
  setSessionCookie(c, session.token)
  return c.json({ ok: true })
})

authRoutes.post('/logout', async (c) => {
  const token = readSessionCookie(c)
  if (token) await deleteSessionQuery(getDb(c.env.DB), await sha256Hex(token))
  clearSessionCookie(c)
  return c.body(null, 204)
})

authRoutes.get('/me', async (c) => {
  const db = getDb(c.env.DB)
  const session = c.get('session')
  const passkey = await anyPasskeyQuery(db)
  const body: Me = {
    authenticated: true,
    session: { deviceName: session.deviceName, createdAt: session.createdAt },
    hasPasskey: passkey.length > 0,
  }
  return c.json(body)
})

authRoutes.post('/passkeys/register/options', async (c) => {
  const db = getDb(c.env.DB)
  const now = nowIso()
  const [settings, existing] = await db.batch([settingsQuery(db, ['webauthn_user_id']), listPasskeysQuery(db)])
  const userHandle = settings[0]?.value
  if (!userHandle) throw new AppError(500, ERROR_CODES.INTERNAL, 'Coś poszło nie tak. Spróbuj ponownie.')

  const options = await registrationOptions(getRpInfo(c), userHandle, existing)
  const challengeId = randomToken(16)
  await db.batch([
    deleteExpiredChallengesQuery(db, now),
    insertChallengeQuery(db, {
      id: challengeId,
      challenge: options.challenge,
      purpose: 'register',
      expiresAt: new Date(Date.parse(now) + CHALLENGE_TTL_MS).toISOString(),
    }),
  ])
  return c.json({ challengeId, options })
})

authRoutes.post('/passkeys/register/verify', async (c) => {
  const db = getDb(c.env.DB)
  const input = await parseJson(c, registerPasskeyVerifySchema)
  const now = nowIso()

  const challenge = await consumeChallenge(db, input.challengeId, 'register', now)
  if (!challenge) throw challengeExpired()

  const verification = await verifyRegistration(input.response, challenge, getRpInfo(c))
  if (!verification?.verified || !verification.registrationInfo) {
    throw new AppError(400, ERROR_CODES.PASSKEY_FAILED, 'Nie udało się zweryfikować klucza dostępu.')
  }
  const { credential } = verification.registrationInfo
  await insertPasskeyQuery(db, {
    credentialId: credential.id,
    publicKey: bytesToBase64Url(credential.publicKey),
    counter: credential.counter,
    transports: credential.transports,
    deviceName: input.deviceName ?? null,
    now,
  })
  return c.json({ ok: true }, 201)
})

const notFoundSession = () => new AppError(404, ERROR_CODES.NOT_FOUND, 'Nie znaleziono sesji.')

authRoutes.get('/sessions', async (c) => {
  const currentId = c.get('session').id
  const rows = await listSessionsQuery(getDb(c.env.DB), nowIso())
  return c.json({ items: rows.map((r) => ({ ...r, current: r.id === currentId })) })
})

/** Wylogowuje wszystkie sesje poza bieżącą. */
authRoutes.post('/sessions/revoke-others', async (c) => {
  const revoked = await revokeOtherSessionsQuery(getDb(c.env.DB), c.get('session').id)
  return c.json({ revoked: revoked.length })
})

authRoutes.delete('/sessions/:id{[0-9a-f]{64}}', async (c) => {
  const id = c.req.param('id')
  if (id === c.get('session').id) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Bieżącą sesję zakończysz przyciskiem „Wyloguj”.')
  }
  const [deleted] = await revokeSessionQuery(getDb(c.env.DB), id)
  if (!deleted) throw notFoundSession()
  return c.body(null, 204)
})

authRoutes.get('/passkeys', async (c) => {
  return c.json({ items: await passkeyListQuery(getDb(c.env.DB)) })
})

/** Usunięcie passkeya nie blokuje logowania — hasło zawsze istnieje. */
authRoutes.delete('/passkeys/:credentialId{[A-Za-z0-9_-]{1,512}}', async (c) => {
  const [deleted] = await deletePasskeyQuery(getDb(c.env.DB), c.req.param('credentialId'))
  if (!deleted) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Nie znaleziono klucza dostępu.')
  return c.body(null, 204)
})

/** Zmiana hasła: ten sam throttle co logowanie, po zmianie inne sesje są unieważniane. */
authRoutes.post('/password', async (c) => {
  const db = getDb(c.env.DB)
  const input = await parseJson(c, changePasswordRequestSchema)
  // Atomowa rezerwacja próby przed PBKDF2 (jak przy logowaniu).
  await reserveAttempt(db, loginKey(clientIp(c)), Date.now())
  const stored = (await getSettings(db, ['password_hash']))['password_hash']
  const result = stored ? await verifyPassword(input.currentPassword, stored) : { valid: false, needsRehash: false }
  if (!stored || !result.valid) {
    throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, 'Obecne hasło jest nieprawidłowe.', 'currentPassword')
  }
  const hash = await hashPassword(input.newPassword)
  await db.batch([
    upsertSettingQuery(db, 'password_hash', hash, nowIso()),
    revokeOtherSessionsQuery(db, c.get('session').id),
    resetThrottleQuery(db, loginKey(clientIp(c))),
  ])
  return c.json({ ok: true })
})
