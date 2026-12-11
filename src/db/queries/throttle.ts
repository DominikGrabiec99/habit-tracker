import { eq, sql } from 'drizzle-orm'
import type { Db } from '../client'
import { throttle } from '../schema'

export type ThrottleKey = 'login' | 'setup'

export interface ThrottleRow {
  failures: number
  lockedUntil: number
}

/**
 * Atomowo rezerwuje próbę (jedno zapytanie, bez odczytu-modyfikacji-zapisu w JS).
 * Okno wygasło i blokada minęła → licznik od 1. W trakcie blokady licznik rośnie
 * tylko do maxFailures + 1 (sygnał „zablokowane”). Próba nr maxFailures ustawia blokadę,
 * ale sama jest jeszcze dozwolona (failures <= maxFailures).
 */
export async function reserveAttemptQuery(db: Db, key: ThrottleKey, nowMs: number, maxFailures: number, windowMs: number, lockMs: number) {
  const expired = sql`(${throttle.windowStart} + ${windowMs} <= ${nowMs} AND ${throttle.lockedUntil} <= ${nowMs})`
  const rows: ThrottleRow[] = await db
    .insert(throttle)
    .values({ key, failures: 1, windowStart: nowMs, lockedUntil: 0 })
    .onConflictDoUpdate({
      target: throttle.key,
      set: {
        failures: sql`CASE WHEN ${expired} THEN 1 ELSE MIN(${throttle.failures} + 1, ${maxFailures + 1}) END`,
        windowStart: sql`CASE WHEN ${expired} THEN ${nowMs} ELSE ${throttle.windowStart} END`,
        lockedUntil: sql`CASE WHEN ${expired} THEN 0 WHEN ${throttle.lockedUntil} > ${nowMs} THEN ${throttle.lockedUntil} WHEN ${throttle.failures} + 1 >= ${maxFailures} THEN ${nowMs + lockMs} ELSE 0 END`,
      },
    })
    .returning({ failures: throttle.failures, lockedUntil: throttle.lockedUntil })
  const row = rows[0]
  if (!row) throw new Error('throttle reserve returned no row')
  return row
}

/** Zeruje licznik (DELETE po PK); do dołączenia do db.batch() po udanej weryfikacji. */
export function resetThrottleQuery(db: Db, key: ThrottleKey) {
  return db.delete(throttle).where(eq(throttle.key, key))
}
