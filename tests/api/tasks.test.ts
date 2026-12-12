import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, createTag, createTask, resetDb, seedTask, setupAccount } from '../setup/helpers'

let cookie: string

interface Task {
  id: number
  title: string
  date: string | null
  startTime: string | null
  durationMin: number | null
  priority: string
  status: string
  recurrence: unknown
  tagIds: number[]
  subtaskCount: { total: number; done: number }
  hasNotes: boolean
  sort: number
  notes?: string | null
  subtasks?: { id: number; title: string; status: string; sort: number }[]
}

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z')) // piątek
})
afterEach(() => vi.useRealTimers())

async function json<T>(res: Response): Promise<T> {
  return (await res.json()) as T
}

async function list() {
  return json<{ today: string; items: Task[]; tags: unknown[]; truncated: boolean }>(await call('/api/tasks', { cookie }))
}

describe('authentication', () => {
  it('returns 401 without a session on every endpoint', async () => {
    const calls: [string, string, unknown?][] = [
      ['GET', '/api/tasks'],
      ['GET', '/api/tasks/done'],
      ['POST', '/api/tasks', { title: 'a' }],
      ['GET', '/api/tasks/1'],
      ['PUT', '/api/tasks/1', { title: 'a' }],
      ['PATCH', '/api/tasks/1', { title: 'a' }],
      ['PATCH', '/api/tasks/1/status', { status: 'done' }],
      ['POST', '/api/tasks/1/subtasks', { title: 'a' }],
      ['DELETE', '/api/tasks/1'],
      ['POST', '/api/tasks/1/move-to-tomorrow'],
      ['POST', '/api/tasks/move-to-tomorrow', {}],
    ]
    for (const [method, path, body] of calls) {
      const res = await call(path, { method, body })
      expect(res.status, `${method} ${path}`).toBe(401)
    }
  })
})

describe('POST /api/tasks', () => {
  it('creates a task with defaults (201)', async () => {
    const res = await call('/api/tasks', { cookie, body: { title: '  Kup mleko ' } })
    expect(res.status).toBe(201)
    const { task } = await json<{ task: Task }>(res)
    expect(task).toMatchObject({
      title: 'Kup mleko',
      date: null,
      startTime: null,
      priority: 'normal',
      status: 'todo',
      recurrence: null,
      tagIds: [],
      subtaskCount: { total: 0, done: 0 },
      hasNotes: false,
      sort: 1,
    })
    expect((await createTask(cookie)).sort).toBe(2)
  })

  it('stores all fields, tags and recurrence', async () => {
    const tag = await createTag(cookie)
    const { task } = await json<{ task: Task }>(
      await call('/api/tasks', {
        cookie,
        body: {
          title: 'Trening',
          notes: 'Nogi',
          date: '2026-12-14',
          startTime: '09:30',
          durationMin: 60,
          priority: 'high',
          tagIds: [tag.id, 9999],
          recurrence: { type: 'weekdays', days: [0, 2] },
        },
      }),
    )
    expect(task).toMatchObject({
      date: '2026-12-14',
      startTime: '09:30',
      durationMin: 60,
      priority: 'high',
      hasNotes: true,
      tagIds: [tag.id],
      recurrence: { type: 'weekdays', days: [0, 2] },
    })
  })

  it.each([
    ['empty title', { title: '  ' }, 'title'],
    ['impossible date', { title: 'a', date: '2026-02-30' }, 'date'],
    ['time without date', { title: 'a', startTime: '09:30' }, 'startTime'],
    ['duration without time', { title: 'a', date: '2026-12-12', durationMin: 30 }, 'durationMin'],
    ['recurrence without date', { title: 'a', recurrence: { type: 'daily' } }, 'recurrence'],
    ['11 tags', { title: 'a', tagIds: Array.from({ length: 11 }, (_, i) => i + 1) }, 'tagIds'],
  ])('rejects %s (400)', async (_name, body, field) => {
    const res = await call('/api/tasks', { cookie, body })
    expect(res.status).toBe(400)
    const { error } = await json<{ error: { code: string; field: string } }>(res)
    expect(error).toMatchObject({ code: 'VALIDATION_ERROR', field })
  })
})

describe('GET /api/tasks', () => {
  it('returns open main tasks ordered by date, no done and no subtasks', async () => {
    const later = await createTask(cookie, { title: 'Później', date: '2026-12-20' })
    const none = await createTask(cookie, { title: 'Bez daty' })
    const today = await createTask(cookie, { title: 'Dziś', date: '2026-12-11' })
    await seedTask({ title: 'Zrobione', date: '2026-12-11', status: 'done' })
    await call(`/api/tasks/${today.id}/subtasks`, { cookie, body: { title: 'Pod' } })
    const body = await list()
    expect(body.today).toBe('2026-12-11')
    expect(body.truncated).toBe(false)
    expect(body.items.map((t) => t.id)).toEqual([today.id, later.id, none.id])
    expect(body.items[0]?.subtaskCount).toEqual({ total: 1, done: 0 })
  })

  it('orders within a day by time (empty last), then priority, then sort', async () => {
    const plain = await createTask(cookie, { title: 'plain', date: '2026-12-11' })
    const high = await createTask(cookie, { title: 'high', date: '2026-12-11', priority: 'high' })
    const late = await createTask(cookie, { title: 'late', date: '2026-12-11', startTime: '18:00' })
    const early = await createTask(cookie, { title: 'early', date: '2026-12-11', startTime: '08:00' })
    expect((await list()).items.map((t) => t.id)).toEqual([early.id, late.id, high.id, plain.id])
  })

  it('truncates at 500 and sets the flag', async () => {
    const { env } = await import('cloudflare:workers')
    const values = Array.from({ length: 501 }, () => `('t', 'todo', 1, '2026-01-01', '2026-01-01')`).join(',')
    await env.DB.prepare(`INSERT INTO tasks (title, status, sort, created_at, updated_at) VALUES ${values}`).run()
    const body = await list()
    expect(body.items).toHaveLength(500)
    expect(body.truncated).toBe(true)
  })
})

describe('GET /api/tasks/done', () => {
  it('pages with a cursor without duplicates and filters by tag', async () => {
    const tag = await createTag(cookie)
    const ids: number[] = []
    for (let i = 0; i < 35; i++) {
      // kilka zadań z identycznym completed_at sprawdza rozstrzyganie po id
      const id = await seedTask({ title: `d${i}`, status: 'done', completedAt: `2026-12-1${i % 3}T09:00:00.000Z` })
      ids.push(id)
    }
    await call(`/api/tasks/${ids[0]}`, {
      cookie,
      method: 'PUT',
      body: { title: 'd0', tagIds: [tag.id] },
    })
    const first = await json<{ items: Task[]; nextCursor: string | null }>(await call('/api/tasks/done', { cookie }))
    expect(first.items).toHaveLength(30)
    expect(first.nextCursor).toMatch(/^2026-12-1\d.*\|\d+$/)
    const second = await json<{ items: Task[]; nextCursor: string | null }>(
      await call(`/api/tasks/done?cursor=${encodeURIComponent(first.nextCursor ?? '')}`, { cookie }),
    )
    expect(second.items).toHaveLength(5)
    expect(second.nextCursor).toBeNull()
    const all = [...first.items, ...second.items].map((t) => t.id)
    expect(new Set(all).size).toBe(35)

    const filtered = await json<{ items: Task[] }>(await call(`/api/tasks/done?tagId=${tag.id}`, { cookie }))
    expect(filtered.items.map((t) => t.id)).toEqual([ids[0]])
  })

  it('rejects an invalid cursor and tagId (400)', async () => {
    expect((await call('/api/tasks/done?cursor=abc', { cookie })).status).toBe(400)
    expect((await call('/api/tasks/done?tagId=x', { cookie })).status).toBe(400)
  })
})

describe('GET /api/tasks/:id', () => {
  it('returns details with notes and subtasks; 404 when missing', async () => {
    const task = await createTask(cookie, { notes: 'Notatka' })
    await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'A' } })
    await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'B' } })
    const { task: detail } = await json<{ task: Task }>(await call(`/api/tasks/${task.id}`, { cookie }))
    expect(detail.notes).toBe('Notatka')
    expect(detail.subtasks?.map((s) => s.title)).toEqual(['A', 'B'])
    expect(detail.subtaskCount.total).toBe(2)

    const missing = await call('/api/tasks/9999', { cookie })
    expect(missing.status).toBe(404)
    expect(await missing.json()).toEqual({ error: { code: 'NOT_FOUND', message: 'Nie znaleziono zadania.' } })
  })
})

describe('PUT /api/tasks/:id', () => {
  it('replaces fields and tags', async () => {
    const a = await createTag(cookie, 'a')
    const b = await createTag(cookie, 'b')
    const task = await createTask(cookie, { date: '2026-12-11', tagIds: [a.id] })
    const res = await call(`/api/tasks/${task.id}`, {
      cookie,
      method: 'PUT',
      body: { title: 'Nowy', date: null, priority: 'high', tagIds: [b.id] },
    })
    expect(res.status).toBe(200)
    const { task: updated } = await json<{ task: Task }>(res)
    expect(updated).toMatchObject({ title: 'Nowy', date: null, priority: 'high', tagIds: [b.id], recurrence: null })
  })

  it('validates (400), 404, and refuses subtasks (400)', async () => {
    const task = await createTask(cookie)
    const sub = await json<{ subtask: { id: number } }>(await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'x' } }))
    expect((await call(`/api/tasks/${task.id}`, { cookie, method: 'PUT', body: { title: '' } })).status).toBe(400)
    expect((await call('/api/tasks/9999', { cookie, method: 'PUT', body: { title: 'a' } })).status).toBe(404)
    expect((await call(`/api/tasks/${sub.subtask.id}`, { cookie, method: 'PUT', body: { title: 'a' } })).status).toBe(400)
  })
})

describe('PATCH /api/tasks/:id (title)', () => {
  it('renames tasks and subtasks, validates, 404', async () => {
    const task = await createTask(cookie)
    const sub = await json<{ subtask: { id: number } }>(await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'x' } }))
    const ok = await call(`/api/tasks/${sub.subtask.id}`, { cookie, method: 'PATCH', body: { title: ' Nowa ' } })
    expect(ok.status).toBe(200)
    expect((await json<{ task: Task }>(ok)).task.title).toBe('Nowa')
    expect((await call(`/api/tasks/${task.id}`, { cookie, method: 'PATCH', body: { title: '' } })).status).toBe(400)
    expect((await call('/api/tasks/9999', { cookie, method: 'PATCH', body: { title: 'a' } })).status).toBe(404)
  })
})

describe('subtasks', () => {
  it('creates ordered subtasks (201), refuses nested ones and more than 30', async () => {
    const task = await createTask(cookie)
    const first = await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'Pierwsze' } })
    expect(first.status).toBe(201)
    const sub = (await json<{ subtask: { id: number; sort: number; status: string } }>(first)).subtask
    expect(sub).toMatchObject({ sort: 1, status: 'todo' })

    const nested = await call(`/api/tasks/${sub.id}/subtasks`, { cookie, body: { title: 'x' } })
    expect(nested.status).toBe(400)
    expect((await call('/api/tasks/9999/subtasks', { cookie, body: { title: 'x' } })).status).toBe(404)
    expect((await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: ' ' } })).status).toBe(400)

    for (let i = 0; i < 29; i++) await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: `s${i}` } })
    const over = await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'za dużo' } })
    expect(over.status).toBe(400)
  })
})

describe('DELETE /api/tasks/:id', () => {
  it('deletes with subtasks and tags (204), then 404', async () => {
    const { env } = await import('cloudflare:workers')
    const tag = await createTag(cookie)
    const task = await createTask(cookie, { tagIds: [tag.id] })
    await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'x' } })
    expect((await call(`/api/tasks/${task.id}`, { method: 'DELETE', cookie })).status).toBe(204)
    expect((await call(`/api/tasks/${task.id}`, { method: 'DELETE', cookie })).status).toBe(404)
    const left = await env.DB.prepare('SELECT (SELECT count(*) FROM tasks) AS t, (SELECT count(*) FROM task_tags) AS tt').first<{ t: number; tt: number }>()
    expect(left).toEqual({ t: 0, tt: 0 })
  })
})
