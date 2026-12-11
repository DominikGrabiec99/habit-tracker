import { Hono } from 'hono'
import { getDb } from '@/db/client'
import { anyPasskeyQuery } from '@/db/queries/passkeys'
import { deleteSessionQuery } from '@/db/queries/sessions'
import { getSettings, insertSettingIfAbsentQuery, settingsQuery } from '@/db/queries/settings'
import { ERROR_CODES } from '@/shared/api-error'
import { nowIso } from '@/shared/date'
import { setupRequestSchema, type SetupStatus } from '@/shared/schemas/auth'
import type { AppEnv } from '../env'
import { safeStringEqual, sha256Hex } from '../lib/crypto'
import { setSessionCookie } from '../lib/cookies'
import { hashPassword } from '../lib/password'
import { buildSession } from '../lib/session'
import { assertNotLocked, parseThrottle, registerFailure, resetThrottleQuery } from '../lib/throttle'
import { newUserHandle } from '../lib/webauthn'
import { AppError, parseJson } from '../middleware/errors'

export const setupRoutes = new Hono<AppEnv>()

setupRoutes.get('/status', async (c) => {
  const db = getDb(c.env.DB)
  const [hash, passkey] = await db.batch([settingsQuery(db, ['password_hash']), anyPasskeyQuery(db)])
  const body: SetupStatus = { configured: hash.length > 0, hasPasskey: passkey.length > 0 }
  return c.json(body)
})

setupRoutes.post('/', async (c) => {
  const db = getDb(c.env.DB)
  const settings = await getSettings(db, ['password_hash', 'setup_throttle'])

  // 1. Konto już istnieje → zawsze 403, przed jakąkolwiek walidacją.
  if (settings['password_hash']) throw new AppError(403, ERROR_CODES.SETUP_DONE, 'Konto jest już skonfigurowane.')

  // 2. Brak sekretu na serwerze.
  const setupCode = c.env.SETUP_CODE
  if (!setupCode) throw new AppError(503, ERROR_CODES.SETUP_UNAVAILABLE, 'Konfiguracja jest niedostępna: brak SETUP_CODE na serwerze.')

  // 3. Throttling.
  const nowMs = Date.now()
  const throttle = parseThrottle(settings['setup_throttle'])
  assertNotLocked(throttle, nowMs)

  // 4. Walidacja.
  const input = await parseJson(c, setupRequestSchema)

  // 5. Kod konfiguracji.
  if (!(await safeStringEqual(input.setupCode, setupCode))) {
    await registerFailure(db, 'setup_throttle', throttle, nowMs)
    throw new AppError(401, ERROR_CODES.INVALID_SETUP_CODE, 'Nieprawidłowy kod konfiguracji.', 'setupCode')
  }

  // 6–7. Hasło, konto i sesja w jednym batchu.
  const passwordHash = await hashPassword(input.password)
  const now = nowIso()
  const session = await buildSession(db, input.deviceName ?? null, now)
  const [created] = await db.batch([
    insertSettingIfAbsentQuery(db, 'password_hash', passwordHash, now),
    insertSettingIfAbsentQuery(db, 'webauthn_user_id', newUserHandle(), now),
    session.query,
    ...resetThrottleQuery(db, 'setup_throttle', throttle),
  ])

  // Wyścig: ktoś inny zdążył założyć konto — wycofaj naszą sesję.
  if (created.length === 0) {
    await deleteSessionQuery(db, await sha256Hex(session.token))
    throw new AppError(403, ERROR_CODES.SETUP_DONE, 'Konto jest już skonfigurowane.')
  }

  setSessionCookie(c, session.token)
  return c.json({ ok: true }, 201)
})
