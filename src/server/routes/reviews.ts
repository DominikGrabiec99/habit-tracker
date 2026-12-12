import { Hono, type Context } from 'hono'
import { getDb } from '@/db/client'
import { deleteReviewQuery, reviewQuery, reviewsInRangeQuery, upsertReviewQuery } from '@/db/queries/reviews'
import { ERROR_CODES } from '@/shared/api-error'
import { isValidDay, nowIso, startOfWeek, todayInWarsaw, weekdayIndex } from '@/shared/date'
import { oldestReviewWeek, reviewEditError, reviewInputSchema } from '@/shared/schemas/reviews'
import type { AppEnv } from '../env'
import { AppError, parseJson } from '../middleware/errors'

export const reviewRoutes = new Hono<AppEnv>()

const invalid = (message: string, field?: string) => new AppError(400, ERROR_CODES.VALIDATION_ERROR, message, field)

function weekParam(c: Context): string {
  const weekStart = c.req.param('weekStart') ?? ''
  if (!isValidDay(weekStart) || weekdayIndex(weekStart) !== 0) throw invalid('Tydzień musi zaczynać się w poniedziałek.', 'weekStart')
  if (weekStart > startOfWeek(todayInWarsaw())) throw invalid('Nie można zapisać przeglądu przyszłego tygodnia.', 'weekStart')
  return weekStart
}

/** Przeglądy z ostatnich 4 tygodni (lista do wyboru i edycji). */
reviewRoutes.get('/', async (c) => {
  const thisWeek = startOfWeek(todayInWarsaw())
  return c.json({ items: await reviewsInRangeQuery(getDb(c.env.DB), oldestReviewWeek(todayInWarsaw()), thisWeek) })
})

reviewRoutes.get('/:weekStart', async (c) => {
  const rows = await reviewQuery(getDb(c.env.DB), weekParam(c))
  return c.json({ review: rows[0] ?? null })
})

/** Zapis przeglądu (ostatnie 4 tygodnie); pusty przegląd usuwa wiersz. */
reviewRoutes.put('/:weekStart', async (c) => {
  const weekStart = weekParam(c)
  const editError = reviewEditError(weekStart, todayInWarsaw())
  if (editError) throw invalid(editError, 'weekStart')
  const input = await parseJson(c, reviewInputSchema)
  const db = getDb(c.env.DB)
  if (input.wentWell === null && input.toImprove === null) {
    await deleteReviewQuery(db, weekStart)
    return c.json({ review: null })
  }
  const [, rows] = await db.batch([upsertReviewQuery(db, weekStart, input, nowIso()), reviewQuery(db, weekStart)])
  return c.json({ review: rows[0] ?? null })
})
