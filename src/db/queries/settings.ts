import { eq, inArray } from 'drizzle-orm'
import type { Db } from '../client'
import { settings } from '../schema'

/** Odczyt wielu kluczy jednym zapytaniem (PK). */
export async function getSettings(db: Db, keys: string[]): Promise<Record<string, string>> {
  const rows = await db.select({ key: settings.key, value: settings.value }).from(settings).where(inArray(settings.key, keys))
  return Object.fromEntries(rows.map((r) => [r.key, r.value]))
}

export function upsertSettingQuery(db: Db, key: string, value: string, now: string) {
  return db
    .insert(settings)
    .values({ key, value, updatedAt: now })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: now } })
}

/** Wstawia klucz tylko jeśli go nie ma; RETURNING jest puste, gdy już istniał. */
export function insertSettingIfAbsentQuery(db: Db, key: string, value: string, now: string) {
  return db.insert(settings).values({ key, value, updatedAt: now }).onConflictDoNothing().returning({ key: settings.key })
}

export function deleteSettingQuery(db: Db, key: string) {
  return db.delete(settings).where(eq(settings.key, key))
}

export function settingsQuery(db: Db, keys: string[]) {
  return db.select({ key: settings.key, value: settings.value }).from(settings).where(inArray(settings.key, keys))
}
