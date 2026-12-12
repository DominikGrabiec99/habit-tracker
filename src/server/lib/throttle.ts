import type { Db } from '@/db/client'
import { deleteStaleThrottleQuery, reserveAttemptQuery, type ThrottleKey } from '@/db/queries/throttle'
import { ERROR_CODES } from '@/shared/api-error'
import { AppError } from '../middleware/errors'

export type { ThrottleKey }

/** Klucz limitu zmiany hasła — osobny od logowania, żeby zmiana hasła nie zerowała licznika prób logowania. */
export const passwordKey = (ip: string): ThrottleKey => `password:${ip}`

/** Klucz limitu logowania dla danego adresu klienta. */
export const loginKey = (ip: string): ThrottleKey => `login:${ip}`
export { resetThrottleQuery } from '@/db/queries/throttle'
export const staleThrottleQuery = (db: Db, nowMs: number) => deleteStaleThrottleQuery(db, nowMs, WINDOW_MS)

export const MAX_FAILURES = 5
export const WINDOW_MS = 15 * 60 * 1000
export const LOCK_MS = 15 * 60 * 1000

/**
 * Rezerwuje próbę PRZED kosztowną weryfikacją (PBKDF2 / porównanie kodu), atomowo w SQL —
 * równoległe żądania nie mogą obejść limitu. Rzuca 429 + Retry-After, gdy limit wyczerpany.
 * Po udanej weryfikacji wołający dołącza resetThrottleQuery do swojego db.batch().
 */
export async function reserveAttempt(db: Db, key: ThrottleKey, nowMs: number): Promise<void> {
  const row = await reserveAttemptQuery(db, key, nowMs, MAX_FAILURES, WINDOW_MS, LOCK_MS)
  if (row.locked) {
    const retryAfter = Math.max(1, Math.ceil((row.lockedUntil - nowMs) / 1000))
    throw new AppError(429, ERROR_CODES.TOO_MANY_ATTEMPTS, 'Zbyt wiele nieudanych prób. Spróbuj ponownie za 15 minut.', undefined, {
      'Retry-After': String(retryAfter),
    })
  }
}
