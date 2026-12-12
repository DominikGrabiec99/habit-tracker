import { and, eq, lte, sql } from 'drizzle-orm'
import type { Db } from '../client'
import { authChallenges } from '../schema'

type Purpose = 'register' | 'login'

export function insertChallengeQuery(db: Db, c: { id: string; challenge: string; purpose: Purpose; expiresAt: string }) {
  return db.insert(authChallenges).values(c)
}

export function deleteExpiredChallengesQuery(db: Db, now: string) {
  return db.delete(authChallenges).where(lte(authChallenges.expiresAt, now))
}

/** Jednorazowe użycie: DELETE ... RETURNING. Zwraca challenge albo null (brak / inny cel / wygasły). */
export async function consumeChallenge(db: Db, id: string, purpose: Purpose, now: string): Promise<string | null> {
  const rows = await db
    .delete(authChallenges)
    .where(and(eq(authChallenges.id, id), eq(authChallenges.purpose, purpose)))
    .returning({ challenge: authChallenges.challenge, expiresAt: authChallenges.expiresAt })
  const row = rows[0]
  if (!row || row.expiresAt <= now) return null
  return row.challenge
}

export const MAX_ACTIVE_CHALLENGES = 20

/**
 * Wstawia wyzwanie tylko, gdy niewygasłych z tego samego IP jest mniej niż `max` (licznik po indeksie
 * (ip, expires_at), jedno atomowe zapytanie). Zwraca false, gdy limit osiągnięty — wtedy nic nie zapisano.
 */
export async function insertChallengeIfRoom(
  db: Db,
  c: { id: string; challenge: string; purpose: Purpose; expiresAt: string },
  now: string,
  ip: string,
  max = MAX_ACTIVE_CHALLENGES,
): Promise<boolean> {
  const rows = await db.all<{ id: string }>(
    sql`INSERT INTO auth_challenges (id, challenge, purpose, expires_at, ip)
        SELECT ${c.id}, ${c.challenge}, ${c.purpose}, ${c.expiresAt}, ${ip}
        WHERE (SELECT COUNT(*) FROM auth_challenges WHERE ip = ${ip} AND expires_at > ${now}) < ${max}
        RETURNING id`,
  )
  return rows.length > 0
}
