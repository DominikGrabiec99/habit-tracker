import { Hono, type Context } from 'hono'
import { getDb } from '@/db/client'
import {
  allTagsQuery,
  deleteTagQuery,
  insertTagQuery,
  tagByNameQuery,
  tagCountQuery,
  updateTagQuery,
} from '@/db/queries/tags'
import { ERROR_CODES } from '@/shared/api-error'
import { nowIso } from '@/shared/date'
import { tagInputSchema } from '@/shared/schemas/tasks'
import { MAX_TAGS } from '@/shared/tasks'
import type { AppEnv } from '../env'
import { AppError, parseJson } from '../middleware/errors'

export const tagRoutes = new Hono<AppEnv>()

const notFoundTag = () => new AppError(404, ERROR_CODES.NOT_FOUND, 'Nie znaleziono tagu.')
const duplicateTag = () => new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Taki tag już istnieje.', 'name')

function idParam(c: Context): number {
  const id = Number(c.req.param('id'))
  if (!Number.isSafeInteger(id)) throw notFoundTag()
  return id
}

tagRoutes.get('/', async (c) => {
  const tags = await allTagsQuery(getDb(c.env.DB))
  return c.json({ tags })
})

tagRoutes.post('/', async (c) => {
  const input = await parseJson(c, tagInputSchema)
  const db = getDb(c.env.DB)
  const [count, existing] = await db.batch([tagCountQuery(db), tagByNameQuery(db, input.name)])
  if (existing.length > 0) throw duplicateTag()
  if (Number(count[0]?.count ?? 0) >= MAX_TAGS) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, `Możesz mieć najwyżej ${MAX_TAGS} tagów.`, 'name')
  }
  const [tag] = await insertTagQuery(db, input, nowIso())
  if (!tag) throw new Error('insert failed')
  return c.json({ tag }, 201)
})

tagRoutes.put('/:id{[0-9]+}', async (c) => {
  const id = idParam(c)
  const input = await parseJson(c, tagInputSchema)
  const db = getDb(c.env.DB)
  if ((await tagByNameQuery(db, input.name, id)).length > 0) throw duplicateTag()
  const [tag] = await updateTagQuery(db, id, input)
  if (!tag) throw notFoundTag()
  return c.json({ tag })
})

tagRoutes.delete('/:id{[0-9]+}', async (c) => {
  const [deleted] = await deleteTagQuery(getDb(c.env.DB), idParam(c))
  if (!deleted) throw notFoundTag()
  return c.body(null, 204)
})
