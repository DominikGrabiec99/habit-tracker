import { Hono, type Context } from 'hono'
import { getDb } from '@/db/client'
import { deleteJournalQuery, isEmptyEntry, journalEntryQuery, journalListQuery, upsertJournalQuery } from '@/db/queries/journal'
import { ERROR_CODES } from '@/shared/api-error'
import { addDays, isValidDay, nowIso, todayInWarsaw } from '@/shared/date'
import { JOURNAL_EDIT_DAYS, JOURNAL_PAGE_SIZE } from '@/shared/goals'
import { journalInputSchema, journalQuerySchema, type JournalListResponse } from '@/shared/schemas/journal'
import type { AppEnv } from '../env'
import { AppError, parseJson, parseQuery } from '../middleware/errors'

export const journalRoutes = new Hono<AppEnv>()

const invalid = (message: string, field?: string) => new AppError(400, ERROR_CODES.VALIDATION_ERROR, message, field)

function dateParam(c: Context): string {
  const date = c.req.param('date') ?? ''
  if (!isValidDay(date)) throw invalid('Podaj poprawną datę.', 'date')
  return date
}

journalRoutes.get('/', async (c) => {
  const { cursor } = parseQuery(c, journalQuerySchema)
  const rows = await journalListQuery(getDb(c.env.DB), cursor)
  const items = rows.slice(0, JOURNAL_PAGE_SIZE)
  const last = items[items.length - 1]
  const body: JournalListResponse = { items, nextCursor: rows.length > JOURNAL_PAGE_SIZE && last ? last.date : null }
  return c.json(body)
})

journalRoutes.get('/:date', async (c) => {
  const rows = await journalEntryQuery(getDb(c.env.DB), dateParam(c))
  return c.json({ entry: rows[0] ?? null })
})

/** Zapis wpisu (dziś − 7 … dziś); pusty wpis (bez notatki, nastroju i energii) usuwa wiersz. */
journalRoutes.put('/:date', async (c) => {
  const date = dateParam(c)
  const today = todayInWarsaw()
  if (date > today || date < addDays(today, -JOURNAL_EDIT_DAYS)) {
    throw invalid(`Wpis można zmieniać tylko z ostatnich ${JOURNAL_EDIT_DAYS} dni.`, 'date')
  }
  const input = await parseJson(c, journalInputSchema)
  const db = getDb(c.env.DB)
  if (isEmptyEntry(input)) {
    await deleteJournalQuery(db, date)
    return c.json({ entry: null })
  }
  const [, rows] = await db.batch([upsertJournalQuery(db, date, input, nowIso()), journalEntryQuery(db, date)])
  return c.json({ entry: rows[0] ?? null })
})
