import { beforeEach, describe, expect, it } from 'vitest'
import { call, createTask, resetDb, seedTask, setupAccount } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
})

interface Project {
  id: number
  name: string
  status: string
  tasksTotal: number
  tasksDone: number
  milestonesTotal: number
  milestonesDone: number
  progress: number
}

async function createProject(body: Record<string, unknown> = {}): Promise<Project> {
  const res = await call('/api/projects', { cookie, body: { name: 'Remont', ...body } })
  expect(res.status).toBe(201)
  return ((await res.json()) as { project: Project }).project
}

describe('/api/projects', () => {
  it('requires a session', async () => {
    expect((await call('/api/projects')).status).toBe(401)
    expect((await call('/api/projects', { body: { name: 'x' } })).status).toBe(401)
    expect((await call('/api/projects/1')).status).toBe(401)
    expect((await call('/api/projects/1/milestones', { body: { title: 'x' } })).status).toBe(401)
    expect((await call('/api/projects/1', { method: 'DELETE' })).status).toBe(401)
  })

  it('creates, lists, updates and deletes a project', async () => {
    const created = await createProject({ name: '  Remont  ', description: 'Salon', dueDate: '2027-03-01' })
    expect(created).toMatchObject({ name: 'Remont', status: 'active', tasksTotal: 0, progress: 0 })

    const list = (await (await call('/api/projects', { cookie })).json()) as { items: Project[] }
    expect(list.items.map((p) => p.id)).toEqual([created.id])

    const put = await call(`/api/projects/${created.id}`, { method: 'PUT', cookie, body: { name: 'Remont 2', status: 'done' } })
    expect(put.status).toBe(200)
    expect(((await put.json()) as { project: Project }).project).toMatchObject({ name: 'Remont 2', status: 'done' })

    expect((await call(`/api/projects/${created.id}`, { method: 'DELETE', cookie })).status).toBe(204)
    expect((await call(`/api/projects/${created.id}`, { cookie })).status).toBe(404)
  })

  it('orders active projects before finished and archived ones', async () => {
    const archived = await createProject({ name: 'A', status: 'archived' })
    const done = await createProject({ name: 'B', status: 'done' })
    const active = await createProject({ name: 'C' })
    const list = (await (await call('/api/projects', { cookie })).json()) as { items: Project[] }
    expect(list.items.map((p) => p.id)).toEqual([active.id, done.id, archived.id])
  })

  it('validates input', async () => {
    for (const body of [{ name: '' }, { name: 'x'.repeat(101) }, { name: 'x', dueDate: '2027-02-30' }, { name: 'x', status: 'bad' }, {}]) {
      const res = await call('/api/projects', { cookie, body })
      expect(res.status, JSON.stringify(body)).toBe(400)
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR')
    }
    expect((await call('/api/projects/1', { method: 'PUT', cookie, body: { name: '' } })).status).toBe(400)
    expect((await call('/api/projects/999', { method: 'PUT', cookie, body: { name: 'x' } })).status).toBe(404)
  })

  it('computes progress from the tasks assigned to the project', async () => {
    const project = await createProject()
    const first = await createTask(cookie, { title: 'Jeden', projectId: project.id })
    await createTask(cookie, { title: 'Dwa', projectId: project.id })
    await createTask(cookie, { title: 'Poza projektem' })
    expect(first.projectId).toBe(project.id)
    await call(`/api/tasks/${first.id}/status`, { method: 'PATCH', cookie, body: { status: 'done' } })

    const detail = (await (await call(`/api/projects/${project.id}`, { cookie })).json()) as {
      project: Project
      tasks: { title: string; status: string; projectId: number }[]
      truncated: boolean
    }
    expect(detail.project).toMatchObject({ tasksTotal: 2, tasksDone: 1, progress: 50 })
    expect(detail.tasks.map((t) => t.title)).toEqual(['Dwa', 'Jeden']) // otwarte przed zrobionymi
    expect(detail.truncated).toBe(false)
  })

  it('rejects a task assigned to a missing project and keeps the project when it is not sent on update', async () => {
    const bad = await call('/api/tasks', { cookie, body: { title: 'x', projectId: 9999 } })
    expect(bad.status).toBe(400)
    expect(((await bad.json()) as { error: { field: string } }).error.field).toBe('projectId')

    const project = await createProject()
    const task = await createTask(cookie, { title: 'T', projectId: project.id })
    const put = await call(`/api/tasks/${task.id}`, { method: 'PUT', cookie, body: { title: 'T2' } })
    expect(((await put.json()) as { task: { projectId: number } }).task.projectId).toBe(project.id)
    const unpinned = await call(`/api/tasks/${task.id}`, { method: 'PUT', cookie, body: { title: 'T2', projectId: null } })
    expect(((await unpinned.json()) as { task: { projectId: number | null } }).task.projectId).toBeNull()
  })

  it('keeps tasks and removes milestones when the project is deleted', async () => {
    const project = await createProject()
    const task = await createTask(cookie, { title: 'Zostaje', projectId: project.id })
    await call(`/api/projects/${project.id}/milestones`, { cookie, body: { title: 'Etap' } })
    expect((await call(`/api/projects/${project.id}`, { method: 'DELETE', cookie })).status).toBe(204)
    const detail = (await (await call(`/api/tasks/${task.id}`, { cookie })).json()) as { task: { projectId: number | null } }
    expect(detail.task.projectId).toBeNull()
  })

  it('limits the number of projects', async () => {
    const values = Array.from({ length: 100 }, () => "('P', 'active', '2026-01-01', '2026-01-01')").join(',')
    const { env } = await import('cloudflare:workers')
    await env.DB.prepare(`INSERT INTO projects (name, status, created_at, updated_at) VALUES ${values}`).run()
    const res = await call('/api/projects', { cookie, body: { name: 'Za dużo' } })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('LIMIT_REACHED')
  })
})

describe('/api/projects/:id/milestones', () => {
  interface Milestone {
    id: number
    title: string
    dueDate: string | null
    done: boolean
    doneAt: string | null
  }

  it('creates, edits, completes, reopens and deletes a milestone', async () => {
    const project = await createProject()
    const base = `/api/projects/${project.id}/milestones`
    const created = await call(base, { cookie, body: { title: '  Malowanie ', dueDate: '2027-01-15' } })
    expect(created.status).toBe(201)
    const milestone = ((await created.json()) as { milestone: Milestone }).milestone
    expect(milestone).toMatchObject({ title: 'Malowanie', dueDate: '2027-01-15', done: false, doneAt: null })

    const edited = await call(`${base}/${milestone.id}`, { method: 'PUT', cookie, body: { title: 'Malowanie ścian' } })
    expect(((await edited.json()) as { milestone: Milestone }).milestone).toMatchObject({ title: 'Malowanie ścian', dueDate: null })

    const done = await call(`${base}/${milestone.id}`, { method: 'PATCH', cookie, body: { done: true } })
    const doneBody = ((await done.json()) as { milestone: Milestone }).milestone
    expect(doneBody.done).toBe(true)
    expect(doneBody.doneAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    const again = await call(`${base}/${milestone.id}`, { method: 'PATCH', cookie, body: { done: true } })
    expect(((await again.json()) as { milestone: Milestone }).milestone.doneAt).toBe(doneBody.doneAt)

    const detail = (await (await call(`/api/projects/${project.id}`, { cookie })).json()) as { project: Project; milestones: Milestone[] }
    expect(detail.project).toMatchObject({ milestonesTotal: 1, milestonesDone: 1 })
    expect(detail.milestones).toHaveLength(1)

    const reopened = await call(`${base}/${milestone.id}`, { method: 'PATCH', cookie, body: { done: false } })
    expect(((await reopened.json()) as { milestone: Milestone }).milestone.done).toBe(false)

    expect((await call(`${base}/${milestone.id}`, { method: 'DELETE', cookie })).status).toBe(204)
    expect((await call(`${base}/${milestone.id}`, { method: 'DELETE', cookie })).status).toBe(404)
  })

  it('validates input and ownership', async () => {
    const project = await createProject()
    const other = await createProject({ name: 'Inny' })
    const base = `/api/projects/${project.id}/milestones`
    expect((await call(base, { cookie, body: { title: '' } })).status).toBe(400)
    expect((await call(base, { cookie, body: { title: 'x', dueDate: 'jutro' } })).status).toBe(400)
    expect((await call('/api/projects/999/milestones', { cookie, body: { title: 'x' } })).status).toBe(404)
    const created = (await (await call(base, { cookie, body: { title: 'x' } })).json()) as { milestone: Milestone }
    expect((await call(`/api/projects/${other.id}/milestones/${created.milestone.id}`, { method: 'PATCH', cookie, body: { done: true } })).status).toBe(404)
    expect((await call(`${base}/${created.milestone.id}`, { method: 'PATCH', cookie, body: { done: 'tak' } })).status).toBe(400)
  })

  it('orders open milestones by due date before done ones', async () => {
    const project = await createProject()
    const base = `/api/projects/${project.id}/milestones`
    const later = (await (await call(base, { cookie, body: { title: 'Później', dueDate: '2027-05-01' } })).json()) as { milestone: Milestone }
    await call(base, { cookie, body: { title: 'Bez terminu' } })
    await call(base, { cookie, body: { title: 'Wcześniej', dueDate: '2027-02-01' } })
    const finished = (await (await call(base, { cookie, body: { title: 'Zrobiony', dueDate: '2026-12-01' } })).json()) as { milestone: Milestone }
    await call(`${base}/${finished.milestone.id}`, { method: 'PATCH', cookie, body: { done: true } })
    const detail = (await (await call(`/api/projects/${project.id}`, { cookie })).json()) as { milestones: Milestone[] }
    expect(detail.milestones.map((m) => m.title)).toEqual(['Wcześniej', 'Później', 'Bez terminu', 'Zrobiony'])
    expect(later.milestone.id).toBeGreaterThan(0)
  })

  it('limits milestones per project', async () => {
    const project = await createProject()
    const { env } = await import('cloudflare:workers')
    const values = Array.from({ length: 50 }, () => `(${project.id}, 'M', '2026-01-01')`).join(',')
    await env.DB.prepare(`INSERT INTO milestones (project_id, title, created_at) VALUES ${values}`).run()
    const res = await call(`/api/projects/${project.id}/milestones`, { cookie, body: { title: 'Pięćdziesiąty pierwszy' } })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('LIMIT_REACHED')
  })

  it('does not count unrelated seeded tasks', async () => {
    const project = await createProject()
    await seedTask({ title: 'Obce' })
    const list = (await (await call('/api/projects', { cookie })).json()) as { items: Project[] }
    expect(list.items[0]).toMatchObject({ id: project.id, tasksTotal: 0 })
  })
})
