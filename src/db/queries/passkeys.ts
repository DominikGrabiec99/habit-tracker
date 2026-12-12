import { desc, eq } from 'drizzle-orm'
import type { Db } from '../client'
import { passkeys } from '../schema'

export interface NewPasskey {
  credentialId: string
  publicKey: string
  counter: number
  transports: string[] | undefined
  deviceName: string | null
  now: string
}

export function insertPasskeyQuery(db: Db, p: NewPasskey) {
  return db.insert(passkeys).values({
    credentialId: p.credentialId,
    publicKey: p.publicKey,
    counter: p.counter,
    transports: p.transports ? JSON.stringify(p.transports) : null,
    deviceName: p.deviceName,
    createdAt: p.now,
  })
}

/** Lista passkeyów (jedno konto → kilka urządzeń; limit chroni przed nieograniczonym odczytem). */
export function listPasskeysQuery(db: Db) {
  return db.select({ credentialId: passkeys.credentialId, transports: passkeys.transports }).from(passkeys).limit(50)
}

/** Najtańsze sprawdzenie „czy jest jakikolwiek passkey” (1 wiersz). */
export function anyPasskeyQuery(db: Db) {
  return db.select({ credentialId: passkeys.credentialId }).from(passkeys).limit(1)
}

export async function findPasskey(db: Db, credentialId: string) {
  const rows = await db.select().from(passkeys).where(eq(passkeys.credentialId, credentialId)).limit(1)
  return rows[0] ?? null
}

export function updatePasskeyUsageQuery(db: Db, credentialId: string, counter: number, now: string) {
  return db.update(passkeys).set({ counter, lastUsedAt: now }).where(eq(passkeys.credentialId, credentialId))
}

/** Passkeye do wyświetlenia (bez klucza publicznego i licznika). */
export function passkeyListQuery(db: Db) {
  return db
    .select({ credentialId: passkeys.credentialId, deviceName: passkeys.deviceName, createdAt: passkeys.createdAt, lastUsedAt: passkeys.lastUsedAt })
    .from(passkeys)
    .orderBy(desc(passkeys.createdAt))
    .limit(50)
}

export function deletePasskeyQuery(db: Db, credentialId: string) {
  return db.delete(passkeys).where(eq(passkeys.credentialId, credentialId)).returning({ credentialId: passkeys.credentialId })
}
