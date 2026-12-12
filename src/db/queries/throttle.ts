import { eq, sql } from 'drizzle-orm'
import type { Db } from '../client'
import { throttle } from '../schema'

/** `setup` (globalny) albo `login:<ip>` / `password:<ip>` (per IP). */
export type ThrottleKey = 'setup' | `login:${string}` | `password:${string}`

export interface ThrottleRow {
  failures: number
  lockedUntil: number
}

/**
 * Atomowo rezerwuje próbę (jedno zapytanie, bez odczytu-modyfikacji-zapisu w JS).
 * Okno wygasło → licznik od 1. Próba nr maxFailures ustawia blokadę, ale sama jest jeszcze dozwolona.
 * W trakcie trwającej blokady `DO UPDATE ... WHERE` nie pasuje, więc nic nie jest zapisywane
 * (pusty RETURNING) — wtedy odczytujemy tylko `locked_until` i zwracamy `locked: true`.
 */
export async function reserveAttemptQuery(
  db: Db,
  key: ThrottleKey,
  nowMs: number,
  maxFailures: number,
  windowMs: number,
  lockMs: number,
): Promise<{ locked: false } | { locked: true; lockedUntil: number }> {
  const expired = sql`(${throttle.windowStart} + ${windowMs} <= ${nowMs})`
  const rows: ThrottleRow[] = await db
    .insert(throttle)
    .values({ key, failures: 1, windowStart: nowMs, lockedUntil: 0 })
    .onConflictDoUpdate({
      target: throttle.key,
      setWhere: sql`${throttle.lockedUntil} <= ${nowMs}`,
      set: {
        failures: sql`CASE WHEN ${expired} THEN 1 ELSE ${throttle.failures} + 1 END`,
        windowStart: sql`CASE WHEN ${expired} THEN ${nowMs} ELSE ${throttle.windowStart} END`,
        lockedUntil: sql`CASE WHEN ${expired} THEN 0 WHEN ${throttle.failures} + 1 >= ${maxFailures} THEN ${nowMs + lockMs} ELSE 0 END`,
      },
    })
    .returning({ failures: throttle.failures, lockedUntil: throttle.lockedUntil })
  if (rows[0]) return { locked: false }
  const [row] = await db.select({ lockedUntil: throttle.lockedUntil }).from(throttle).where(eq(throttle.key, key))
  return { locked: true, lockedUntil: row?.lockedUntil ?? nowMs + lockMs }
}

/** Zeruje licznik (DELETE po PK); do dołączenia do db.batch() po udanej weryfikacji. */
export function resetThrottleQuery(db: Db, key: ThrottleKey) {
  return db.delete(throttle).where(eq(throttle.key, key))
}

/** Sprząta wygasłe wpisy (okno minęło, blokada zdjęta) — wołane po udanym logowaniu, żeby tabela per IP nie rosła. */
export function deleteStaleThrottleQuery(db: Db, nowMs: number, windowMs: number) {
  return db.delete(throttle).where(sql`${throttle.windowStart} + ${windowMs} <= ${nowMs} AND ${throttle.lockedUntil} <= ${nowMs}`)
}
