
import { Hono, type Context } from 'hono'
import { getDb } from '@/db/client'
import { goalsByIdsQuery } from '@/db/queries/goals'
import { mainTaskIdsQuery, replacePlan, planItemsQuery, toPlanItems } from '@/db/queries/plan'
import { ERROR_CODES } from '@/shared/api-error'
import { addDays, isValidDay, todayInWarsaw } from '@/shared/date'
import { planInputSchema, type PlanResponse } from '@/shared/schemas/plan'
import type { AppEnv } from '../env'
import { AppError, parseJson } from '../middleware/errors'

export const planRoutes = new Hono<AppEnv>()

const invalid = (message: string, field?: string) => new AppError(400, ERROR_CODES.VALIDATION_ERROR, message, field)

function dateParam(c: Context): string {
  const date = c.req.param('date') ?? ''
  if (!isValidDay(date)) throw invalid('Podaj poprawną datę.', 'date')
  return date
}

async function readPlan(c: Context<AppEnv>, date: string): Promise<PlanResponse> {
  return { date, items: toPlanItems(await planItemsQuery(getDb(c.env.DB), date)) }
}

planRoutes.get('/:date', async (c) => c.json(await readPlan(c, dateParam(c))))

/** Zastępuje Top 3 dnia (dziś albo jutro). */
planRoutes.put('/:date', async (c) => {
  const date = dateParam(c)
  const today = todayInWarsaw()
  if (date !== today && date !== addDays(today, 1)) throw invalid('Plan można ustawić tylko na dziś albo jutro.', 'date')
  const { items } = await parseJson(c, planInputSchema)
  const db = getDb(c.env.DB)

  const taskIds = items.flatMap((i) => ('taskId' in i ? [i.taskId] : []))
  const goalIds = items.flatMap((i) => ('goalId' in i ? [i.goalId] : []))
  if (taskIds.length > 0) {
    const found = await mainTaskIdsQuery(db, taskIds)
    if (found.length !== taskIds.length) throw invalid('Któreś z wybranych zadań nie istnieje lub jest podzadaniem.', 'items')
  }
  if (goalIds.length > 0) {
    const found = await goalsByIdsQuery(db, goalIds)
    if (found.length !== goalIds.length || found.some((g) => g.period !== 'day' || g.periodStart !== date)) {
      throw invalid('Do Top 3 można wybrać tylko cele dnia z tej daty.', 'items')
    }
  }

  // Sprawdzenie istnienia i zapis w jednej transakcji — gdy pozycja zniknęła po walidacji, nic się nie zmienia.
  const { inserted } = await replacePlan(db, date, items)
  if (items.length > 0 && inserted !== items.length) throw invalid('Któraś z wybranych pozycji już nie istnieje.', 'items')
  return c.json(await readPlan(c, date))
})

