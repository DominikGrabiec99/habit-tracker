import { Hono, type Context } from 'hono'
import { getDb } from '@/db/client'
import { getSettings, upsertSettingQuery } from '@/db/queries/settings'
import { nowIso } from '@/shared/date'
import type { IcsLinkResponse } from '@/shared/schemas/calendar'
import type { AppEnv } from '../env'
import { randomToken } from '../lib/crypto'
import { ICS_TOKEN_KEY } from './calendar'

export const settingsRoutes = new Hono<AppEnv>()

function linkFor(c: Context<AppEnv>, token: string | undefined): IcsLinkResponse {
  if (!token) return { url: null }
  return { url: `${new URL(c.req.url).origin}/api/calendar.ics?token=${encodeURIComponent(token)}` }
}

settingsRoutes.get('/ics', async (c) => {
  const stored = await getSettings(getDb(c.env.DB), [ICS_TOKEN_KEY])
  return c.json(linkFor(c, stored[ICS_TOKEN_KEY]))
})

/** Tworzy link albo wymienia token (stary przestaje działać). */
settingsRoutes.post('/ics', async (c) => {
  const token = randomToken(32)
  await upsertSettingQuery(getDb(c.env.DB), ICS_TOKEN_KEY, token, nowIso())
  return c.json(linkFor(c, token))
})
