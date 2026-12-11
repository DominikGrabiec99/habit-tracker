import { createMiddleware } from 'hono/factory'
import { getDb } from '@/db/client'
import { findValidSession, touchSessionQuery } from '@/db/queries/sessions'
import { ERROR_CODES } from '@/shared/api-error'
import { addDaysIso, nowIso } from '@/shared/date'
import { sha256Hex } from '../lib/crypto'
import { clearSessionCookie, readSessionCookie, setSessionCookie } from '../lib/cookies'
import { SESSION_DAYS, SESSION_REFRESH_AFTER_MS } from '../lib/session'
import type { AppEnv } from '../env'
import { AppError } from './errors'

/** Dokładne ścieżki dostępne bez sesji. */
export const PUBLIC_PATHS: ReadonlySet<string> = new Set([
  '/api/setup',
  '/api/setup/status',
  '/api/auth/login',
  '/api/auth/login/options',
  '/api/calendar.ics',
])

export const sessionMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  if (PUBLIC_PATHS.has(c.req.path)) return next()

  const token = readSessionCookie(c)
  const unauthorized = () => {
    if (token) clearSessionCookie(c)
    return new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Sesja wygasła. Zaloguj się ponownie.')
  }
  if (!token) throw unauthorized()

  const db = getDb(c.env.DB)
  const now = nowIso()
  const session = await findValidSession(db, await sha256Hex(token), now)
  if (!session) throw unauthorized()

  // Przedłużanie najwyżej raz na dobę (oszczędność zapisów D1).
  if (Date.parse(now) - Date.parse(session.lastSeenAt) > SESSION_REFRESH_AFTER_MS) {
    await touchSessionQuery(db, session.id, now, addDaysIso(now, SESSION_DAYS))
    setSessionCookie(c, token)
  }

  c.set('session', { id: session.id, deviceName: session.deviceName, createdAt: session.createdAt })
  await next()
})
