import type { Db } from '@/db/client'
import { insertSessionQuery } from '@/db/queries/sessions'
import { addDaysIso, nowIso } from '@/shared/date'
import { randomToken, sha256Hex } from './crypto'

export const SESSION_DAYS = 365
export const SESSION_REFRESH_AFTER_MS = 24 * 60 * 60 * 1000

export interface NewSessionData {
  token: string
  query: ReturnType<typeof insertSessionQuery>
}

/** Tworzy losowy token i zapytanie wstawiające sesję (w bazie tylko sha256 tokenu). */
export async function buildSession(db: Db, deviceName: string | null, now: string = nowIso()): Promise<NewSessionData> {
  const token = randomToken(32)
  const id = await sha256Hex(token)
  return { token, query: insertSessionQuery(db, { id, deviceName, now, expiresAt: addDaysIso(now, SESSION_DAYS) }) }
}
