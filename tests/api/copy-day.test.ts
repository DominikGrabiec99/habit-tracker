import { env } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, createGoal, createTag, createTask, resetDb, seedTask, setupAccount } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z'))
})
afterEach(() => vi.useRealTimers())

interface CopyResult {
  copied: number
  skipped: number
  planCopied: boolean
  to: string
}

const copy = (body: unknown, withCookie = true) =>
  call('/api/tasks/copy-day', { method: 'POST', body, ...(withCookie ? { cookie } : {}) })
const FROM = '2026-12-11'
const TO = '2026-12-12'

interface DetailTask {
  id: number
  title: string
  date: string | null
  status: string
  startTime: string | null
  durationMin: number | null
  priority: string
  tagIds: number[]
  projectId: number | null
  notes: string | null
  subtasks: { title: string; status: string }[]
}

async function tasksOn(date: string): Promise<DetailTask[]> {
  const rows = await env.DB.prepare("SELECT id FROM tasks WHERE date = ? AND parent_id IS NULL ORDER BY id").bind(date).all<{ id: number }>()
  const out: DetailTask[] = []
  for (const r of rows.results) {
    out.push(((await (await call(`/api/tasks/${r.id}`, { cookie })).json()) as { task: DetailTask }).task)
  }
  return out
}

describe('POST /api/tasks/copy-day', () => {
  it('requires a session (401)', async () => {
    expect((await copy({ from: FROM, to: TO }, false)).status).toBe(401)
  })

  it('validates input (400)', async () => {
    expect((await copy({ from: FROM })).status).toBe(400)
    expect((await copy({ from: FROM, to: FROM })).status).toBe(400)
    expect((await copy({ from: 'x', to: TO })).status).toBe(400)
    expect((await copy({ from: FROM, to: '2026-02-30' })).status).toBe(400)
    // max +30 dni od dziś
    expect((await copy({ from: FROM, to: '2027-01-11' })).status).toBe(400)
    expect((await copy({ from: FROM, to: '2027-01-10' })).status).toBe(200)
  })

  it('copies tasks as todo with notes, time, duration, priority, tags, project and subtasks', async () => {
    const tag = await createTag(cookie, 'dom')
    const project = (await (await call('/api/projects', { cookie, body: { name: 'Projekt' } })).json()) as { project: { id: number } }
    const task = await createTask(cookie, {
      title: 'Zakupy',
      notes: 'Mleko',
      date: FROM,
      startTime: '09:30',
      durationMin: 45,
      priority: 'high',
      tagIds: [tag.id],
      projectId: project.project.id,
    })
    await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'Sklep A' } })
    const sub = (await (await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'Sklep B' } })).json()) as { subtask: { id: number } }
    await call(`/api/tasks/${sub.subtask.id}/status`, { cookie, method: 'PATCH', body: { status: 'done' } })
    await call(`/api/tasks/${task.id}/status`, { cookie, method: 'PATCH', body: { status: 'done' } })
    await createTask(cookie, { title: 'Bez tagów', date: FROM })

    const res = await copy({ from: FROM, to: TO })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ copied: 2, skipped: 0, planCopied: false, to: TO })

    const copies = await tasksOn(TO)
    expect(copies.map((t) => t.title)).toEqual(['Zakupy', 'Bez tagów'])
    expect(copies[0]).toMatchObject({
      status: 'todo',
      notes: 'Mleko',
      startTime: '09:30',
      durationMin: 45,
      priority: 'high',
      tagIds: [tag.id],
      projectId: project.project.id,
    })
    expect(copies[0]?.subtasks.map((s) => [s.title, s.status])).toEqual([['Sklep A', 'todo'], ['Sklep B', 'todo']])
    expect(copies[1]?.tagIds).toEqual([])
    // Źródło bez zmian (zadanie nadal zrobione).
    const source = await tasksOn(FROM)
    expect(source.map((t) => [t.title, t.status])).toEqual([['Zakupy', 'done'], ['Bez tagów', 'todo']])
    expect(source[0]?.subtasks).toHaveLength(2)
  })

  it('skips recurring tasks and tasks already present on the target day, so a second click adds nothing', async () => {
    await createTask(cookie, { title: 'Powtarzane', date: FROM, recurrence: { type: 'daily' } })
    await createTask(cookie, { title: 'Jest już', date: FROM })
    await createTask(cookie, { title: 'Nowe', date: FROM })
    await createTask(cookie, { title: 'Jest już', date: TO })

    expect(await (await copy({ from: FROM, to: TO })).json()).toEqual({ copied: 1, skipped: 2, planCopied: false, to: TO })
    expect(await (await copy({ from: FROM, to: TO })).json()).toEqual({ copied: 0, skipped: 3, planCopied: false, to: TO })
    const titles = (await tasksOn(TO)).map((t) => t.title).sort()
    expect(titles).toEqual(['Jest już', 'Nowe'])
  })

  it('copies the Top 3 plan when the target day has none (tasks only, mapped to the new tasks)', async () => {
    const a = await createTask(cookie, { title: 'A', date: FROM })
    const b = await createTask(cookie, { title: 'B', date: FROM })
    const goal = await createGoal(cookie, { title: 'Cel dnia', period: 'day', periodStart: FROM })
    await call(`/api/plan/${FROM}`, { cookie, method: 'PUT', body: { items: [{ taskId: b.id }, { goalId: goal.id }, { taskId: a.id }] } })

    const res = (await (await copy({ from: FROM, to: TO })).json()) as CopyResult
    expect(res).toMatchObject({ copied: 2, planCopied: true })
    const plan = (await (await call(`/api/plan/${TO}`, { cookie })).json()) as { items: { position: number; title: string; id: number }[] }
    expect(plan.items.map((i) => [i.position, i.title])).toEqual([[1, 'B'], [2, 'A']])
    expect(plan.items.map((i) => i.id)).not.toContain(a.id)
    // Plan źródłowy zostaje.
    expect(((await (await call(`/api/plan/${FROM}`, { cookie })).json()) as { items: unknown[] }).items).toHaveLength(3)
  })

  it('does not overwrite an existing plan on the target day', async () => {
    const a = await createTask(cookie, { title: 'A', date: FROM })
    const mine = await createTask(cookie, { title: 'Moje', date: TO })
    await call(`/api/plan/${FROM}`, { cookie, method: 'PUT', body: { items: [{ taskId: a.id }] } })
    await call(`/api/plan/${TO}`, { cookie, method: 'PUT', body: { items: [{ taskId: mine.id }] } })

    expect(((await (await copy({ from: FROM, to: TO })).json()) as CopyResult).planCopied).toBe(false)
    const plan = (await (await call(`/api/plan/${TO}`, { cookie })).json()) as { items: { title: string }[] }
    expect(plan.items.map((i) => i.title)).toEqual(['Moje'])
  })

  it('returns zeros for an empty day', async () => {
    expect(await (await copy({ from: FROM, to: TO })).json()).toEqual({ copied: 0, skipped: 0, planCopied: false, to: TO })
  })

  it('copies at most 100 tasks and counts the rest as skipped', async () => {
    for (let i = 0; i < 103; i++) await seedTask({ title: `Z${i}`, date: FROM })
    const res = (await (await copy({ from: FROM, to: TO })).json()) as CopyResult
    expect(res).toMatchObject({ copied: 100, skipped: 3 })
    expect((await env.DB.prepare('SELECT count(*) AS n FROM tasks WHERE date = ?').bind(TO).first<{ n: number }>())?.n).toBe(100)
  })
})
