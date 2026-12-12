import { Hono } from 'hono'
import { getDb } from '@/db/client'
import { deleteSubscriptionQuery, listSubscriptionsQuery, upsertSubscriptionQuery } from '@/db/queries/push'
import { ERROR_CODES } from '@/shared/api-error'
import { nowIso } from '@/shared/date'
import type { PushStateResponse, PushTestResponse } from '@/shared/schemas/push'
import { pushSubscribeSchema, pushUnsubscribeSchema } from '@/shared/schemas/push'
import type { AppEnv } from '../env'
import { AppError, parseJson } from '../middleware/errors'
import { createSender, vapidFromEnv } from '../push/send'

export const pushRoutes = new Hono<AppEnv>()

/** Stan powiadomień: klucz publiczny VAPID (dla `pushManager.subscribe`) i lista urządzeń. */
pushRoutes.get('/', async (c) => {
  const rows = await listSubscriptionsQuery(getDb(c.env.DB))
  const body: PushStateResponse = {
    publicKey: vapidFromEnv(c.env) ? (c.env.VAPID_PUBLIC_KEY ?? null) : null,
    devices: rows.map((r) => ({ endpoint: r.endpoint, deviceName: r.deviceName, createdAt: r.createdAt, lastSuccessAt: r.lastSuccessAt })),
  }
  return c.json(body)
})

pushRoutes.post('/subscribe', async (c) => {
  const input = await parseJson(c, pushSubscribeSchema)
  await upsertSubscriptionQuery(
    getDb(c.env.DB),
    { endpoint: input.endpoint, p256dh: input.keys.p256dh, auth: input.keys.auth, deviceName: input.deviceName ?? null },
    nowIso(),
  )
  return c.json({ ok: true }, 201)
})

pushRoutes.delete('/subscribe', async (c) => {
  const { endpoint } = await parseJson(c, pushUnsubscribeSchema)
  await deleteSubscriptionQuery(getDb(c.env.DB), endpoint)
  return c.body(null, 204)
})

/** Wysyła testowe powiadomienie na wszystkie urządzenia. */
pushRoutes.post('/test', async (c) => {
  const vapid = vapidFromEnv(c.env)
  if (!vapid) throw new AppError(503, ERROR_CODES.PUSH_NOT_CONFIGURED, 'Powiadomienia nie są skonfigurowane na serwerze.')
  const db = getDb(c.env.DB)
  const subs = await listSubscriptionsQuery(db)
  if (subs.length === 0) throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Najpierw włącz powiadomienia na tym urządzeniu.')
  const send = createSender(db, vapid, subs)
  const result: PushTestResponse = await send({
    title: 'Habit Tracker',
    body: 'Testowe powiadomienie — wszystko działa.',
    url: '/today',
    tag: 'test',
  })
  return c.json(result)
})
