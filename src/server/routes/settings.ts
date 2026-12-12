import { Hono, type Context } from 'hono'
import { getDb } from '@/db/client'
import { getSettings, upsertSettingQuery } from '@/db/queries/settings'
import { NOTIFICATION_SETTINGS_KEY, notificationSettingsSchema, parseNotificationSettings } from '@/shared/notifications'
import { nowIso } from '@/shared/date'
import type { IcsLinkResponse } from '@/shared/schemas/calendar'
import type { AppEnv } from '../env'
import { parseJson } from '../middleware/errors'
import { randomToken } from '../lib/crypto'
import { publicOrigin } from '../lib/origin'
import { ICS_TOKEN_KEY } from './calendar'

export const settingsRoutes = new Hono<AppEnv>()

function linkFor(c: Context<AppEnv>, token: string | undefined): IcsLinkResponse {
  if (!token) return { url: null }
  return { url: `${publicOrigin(c)}/api/calendar.ics?token=${encodeURIComponent(token)}` }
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

settingsRoutes.get('/notifications', async (c) => {
  const stored = await getSettings(getDb(c.env.DB), [NOTIFICATION_SETTINGS_KEY])
  return c.json(parseNotificationSettings(stored[NOTIFICATION_SETTINGS_KEY]))
})

settingsRoutes.put('/notifications', async (c) => {
  const input = await parseJson(c, notificationSettingsSchema)
  await upsertSettingQuery(getDb(c.env.DB), NOTIFICATION_SETTINGS_KEY, JSON.stringify(input), nowIso())
  return c.json(input)
})
