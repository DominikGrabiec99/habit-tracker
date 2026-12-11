import { eq, gt, lte, and } from 'drizzle-orm'
import type { Db } from '../client'
import { sessions } from '../schema'

export interface NewSession {
  id: string
  deviceName: string | null
  now: string
  expiresAt: string
}

export function insertSessionQuery(db: Db, s: NewSession) {
  return db.insert(sessions).values({ id: s.id, deviceName: s.deviceName, createdAt: s.now, lastSeenAt: s.now, expiresAt: s.expiresAt })
}

export async function findValidSession(db: Db, id: string, now: string) {
  const rows = await db
    .select({ id: sessions.id, deviceName: sessions.deviceName, createdAt: sessions.createdAt, lastSeenAt: sessions.lastSeenAt })
    .from(sessions)
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, now)))
    .limit(1)
  return rows[0] ?? null
}

export function touchSessionQuery(db: Db, id: string, now: string, expiresAt: string) {
  return db.update(sessions).set({ lastSeenAt: now, expiresAt }).where(eq(sessions.id, id))
}

export function deleteSessionQuery(db: Db, id: string) {
  return db.delete(sessions).where(eq(sessions.id, id))
}

export function deleteExpiredSessionsQuery(db: Db, now: string) {
  return db.delete(sessions).where(lte(sessions.expiresAt, now))
}
