import type { Db } from '@/db/client'
import { deleteSettingQuery, upsertSettingQuery } from '@/db/queries/settings'
import { ERROR_CODES } from '@/shared/api-error'
import { AppError } from '../middleware/errors'

export type ThrottleKey = 'login_throttle' | 'setup_throttle'

export const MAX_FAILURES = 5
export const WINDOW_MS = 15 * 60 * 1000
export const LOCK_MS = 15 * 60 * 1000

export interface ThrottleState {
  failures: number
  windowStart: number
  lockedUntil: number
}

export function parseThrottle(raw: string | undefined): ThrottleState | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Partial<ThrottleState>
    if (typeof v.failures === 'number' && typeof v.windowStart === 'number' && typeof v.lockedUntil === 'number') {
      return { failures: v.failures, windowStart: v.windowStart, lockedUntil: v.lockedUntil }
    }
  } catch {
    // uszkodzony wpis traktujemy jak brak
  }
  return null
}

/** Rzuca 429 z Retry-After, gdy blokada trwa. */
export function assertNotLocked(state: ThrottleState | null, nowMs: number): void {
  if (state && state.lockedUntil > nowMs) {
    const retryAfter = Math.max(1, Math.ceil((state.lockedUntil - nowMs) / 1000))
    throw new AppError(429, ERROR_CODES.TOO_MANY_ATTEMPTS, 'Zbyt wiele nieudanych prób. Spróbuj ponownie za 15 minut.', undefined, {
      'Retry-After': String(retryAfter),
    })
  }
}

export function nextFailureState(state: ThrottleState | null, nowMs: number): ThrottleState {
  const inWindow = state !== null && nowMs - state.windowStart < WINDOW_MS
  const failures = inWindow ? state.failures + 1 : 1
  const windowStart = inWindow ? state.windowStart : nowMs
  return { failures, windowStart, lockedUntil: failures >= MAX_FAILURES ? nowMs + LOCK_MS : 0 }
}

export async function registerFailure(db: Db, key: ThrottleKey, state: ThrottleState | null, nowMs: number): Promise<void> {
  await upsertSettingQuery(db, key, JSON.stringify(nextFailureState(state, nowMs)), new Date(nowMs).toISOString())
}

/** Zapytanie zerujące licznik — do dołączenia do db.batch(); tylko gdy były błędy. */
export function resetThrottleQuery(db: Db, key: ThrottleKey, state: ThrottleState | null) {
  return state && state.failures > 0 ? [deleteSettingQuery(db, key)] : []
}
