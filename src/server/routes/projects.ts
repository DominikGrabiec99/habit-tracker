import { Hono, type Context } from 'hono'
import { getDb } from '@/db/client'
import {
  deleteMilestoneQuery,
  deleteProjectQuery,
  findProject,
  insertMilestoneQuery,
  insertProjectQuery,
  milestoneByIdQuery,
  milestoneCountQuery,
  milestonesQuery,
  projectByIdQuery,
  projectCountQuery,
  projectsListQuery,
  projectTasksQuery,
  setMilestoneDoneQuery,
  toMilestoneDto,
  toProjectDto,
  updateMilestoneQuery,
  updateProjectQuery,
} from '@/db/queries/projects'
import { allTagsQuery } from '@/db/queries/tags'
import { toTaskDto } from '@/db/queries/tasks'
import { ERROR_CODES } from '@/shared/api-error'
import { nowIso } from '@/shared/date'
import { MAX_MILESTONES, MAX_PROJECTS, PROJECT_TASKS_LIMIT } from '@/shared/projects'
import {
  milestoneDoneSchema,
  milestoneInputSchema,
  projectInputSchema,
  type ProjectDetailResponse,
} from '@/shared/schemas/projects'
import type { AppEnv } from '../env'
import { AppError, parseJson } from '../middleware/errors'

export const projectRoutes = new Hono<AppEnv>()

const notFoundProject = () => new AppError(404, ERROR_CODES.NOT_FOUND, 'Nie znaleziono projektu.')
const notFoundMilestone = () => new AppError(404, ERROR_CODES.NOT_FOUND, 'Nie znaleziono kamienia milowego.')

function numberParam(c: Context, name: string, fail: () => AppError): number {
  const value = Number(c.req.param(name))
  if (!Number.isSafeInteger(value)) throw fail()
  return value
}

projectRoutes.get('/', async (c) => {
  const rows = await projectsListQuery(getDb(c.env.DB))
  return c.json({ items: rows.map(toProjectDto) })
})

projectRoutes.post('/', async (c) => {
  const input = await parseJson(c, projectInputSchema)
  const db = getDb(c.env.DB)
  const [count] = await projectCountQuery(db)
  if (Number(count?.count ?? 0) >= MAX_PROJECTS) {
    throw new AppError(400, ERROR_CODES.LIMIT_REACHED, `Możesz mieć najwyżej ${MAX_PROJECTS} projektów.`, 'name')
  }
  const [created] = await insertProjectQuery(db, input, nowIso())
  if (!created) throw new Error('insert failed')
  const [row] = await projectByIdQuery(db, created.id)
  if (!row) throw new Error('select failed')
  return c.json({ project: toProjectDto(row) }, 201)
})

projectRoutes.get('/:id{[0-9]+}', async (c) => {
  const db = getDb(c.env.DB)
  const id = numberParam(c, 'id', notFoundProject)
  const [rows, milestones, tasks, tags] = await db.batch([
    projectByIdQuery(db, id),
    milestonesQuery(db, id),
    projectTasksQuery(db, id),
    allTagsQuery(db),
  ])
  const row = rows[0]
  if (!row) throw notFoundProject()
  const body: ProjectDetailResponse = {
    project: toProjectDto(row),
    milestones: milestones.map(toMilestoneDto),
    tasks: tasks.slice(0, PROJECT_TASKS_LIMIT).map(toTaskDto),
    tags,
    truncated: tasks.length > PROJECT_TASKS_LIMIT,
  }
  return c.json(body)
})

projectRoutes.put('/:id{[0-9]+}', async (c) => {
  const db = getDb(c.env.DB)
  const id = numberParam(c, 'id', notFoundProject)
  const input = await parseJson(c, projectInputSchema)
  const [updated] = await updateProjectQuery(db, id, input, nowIso())
  if (!updated) throw notFoundProject()
  const [row] = await projectByIdQuery(db, id)
  if (!row) throw notFoundProject()
  return c.json({ project: toProjectDto(row) })
})

projectRoutes.delete('/:id{[0-9]+}', async (c) => {
  const [deleted] = await deleteProjectQuery(getDb(c.env.DB), numberParam(c, 'id', notFoundProject))
  if (!deleted) throw notFoundProject()
  return c.body(null, 204)
})

projectRoutes.post('/:id{[0-9]+}/milestones', async (c) => {
  const db = getDb(c.env.DB)
  const projectId = numberParam(c, 'id', notFoundProject)
  const input = await parseJson(c, milestoneInputSchema)
  if (!(await findProject(db, projectId))) throw notFoundProject()
  const [count] = await milestoneCountQuery(db, projectId)
  if (Number(count?.count ?? 0) >= MAX_MILESTONES) {
    throw new AppError(400, ERROR_CODES.LIMIT_REACHED, `Projekt może mieć najwyżej ${MAX_MILESTONES} kamieni milowych.`, 'title')
  }
  const [created] = await insertMilestoneQuery(db, projectId, input, nowIso())
  if (!created) throw new Error('insert failed')
  return c.json({ milestone: toMilestoneDto(created) }, 201)
})

projectRoutes.put('/:id{[0-9]+}/milestones/:milestoneId{[0-9]+}', async (c) => {
  const projectId = numberParam(c, 'id', notFoundProject)
  const id = numberParam(c, 'milestoneId', notFoundMilestone)
  const input = await parseJson(c, milestoneInputSchema)
  const [row] = await updateMilestoneQuery(getDb(c.env.DB), projectId, id, input)
  if (!row) throw notFoundMilestone()
  return c.json({ milestone: toMilestoneDto(row) })
})

projectRoutes.patch('/:id{[0-9]+}/milestones/:milestoneId{[0-9]+}', async (c) => {
  const db = getDb(c.env.DB)
  const projectId = numberParam(c, 'id', notFoundProject)
  const id = numberParam(c, 'milestoneId', notFoundMilestone)
  const { done } = await parseJson(c, milestoneDoneSchema)
  if (!done) {
    const [row] = await setMilestoneDoneQuery(db, projectId, id, null)
    if (!row) throw notFoundMilestone()
    return c.json({ milestone: toMilestoneDto(row) })
  }
  // Ponowne „zrobione” zachowuje pierwotny znacznik.
  const [existing] = await milestoneByIdQuery(db, projectId, id)
  if (!existing) throw notFoundMilestone()
  if (existing.doneAt) return c.json({ milestone: toMilestoneDto(existing) })
  const [row] = await setMilestoneDoneQuery(db, projectId, id, nowIso())
  if (!row) throw notFoundMilestone()
  return c.json({ milestone: toMilestoneDto(row) })
})

projectRoutes.delete('/:id{[0-9]+}/milestones/:milestoneId{[0-9]+}', async (c) => {
  const [deleted] = await deleteMilestoneQuery(
    getDb(c.env.DB),
    numberParam(c, 'id', notFoundProject),
    numberParam(c, 'milestoneId', notFoundMilestone),
  )
  if (!deleted) throw notFoundMilestone()
  return c.body(null, 204)
})
