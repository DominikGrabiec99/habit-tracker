import { env } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, createTask, resetDb, setupAccount } from '../setup/helpers'

const TODAY = '2026-12-11'
let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z'))
})
afterEach(() => vi.useRealTimers())

const schedule = (body: unknown, withCookie = true) =>
  call('/api/tasks/schedule-many', { method: 'POST', body, ...(withCookie ? { cookie } : {}) })

const newTask = async (body: Record<string, unknown>) => (await createTask(cookie, body)).id

const row = (id: number) =>
  env.DB.prepare('SELECT date, start_time AS startTime, duration_min AS durationMin FROM tasks WHERE id = ?')
    .bind(id)
    .first<{ date: string | null; startTime: string | null; durationMin: number | null }>()

describe('GET /api/tasks/backlog', () => {
  it('requires a session', async () => {
    expect((await call('/api/tasks/backlog')).status).toBe(401)
  })

  it('returns only open undated main tasks: urgent first, then newest', async () => {
    const older = await newTask({ title: 'starsze' })
    vi.setSystemTime(new Date('2026-12-11T10:01:00Z'))
    const urgent = await newTask({ title: 'pilne', priority: 'high' })
    vi.setSystemTime(new Date('2026-12-11T10:02:00Z'))
    const newer = await newTask({ title: 'nowsze' })
    await newTask({ title: 'z datą', date: TODAY })
    const done = await newTask({ title: 'zrobione' })
    await call(`/api/tasks/${done}/status`, { method: 'PATCH', body: { status: 'done' }, cookie })
    await call(`/api/tasks/${older}/subtasks`, { method: 'POST', body: { title: 'sub' }, cookie })

    const res = await call('/api/tasks/backlog', { cookie })
    expect(res.status).toBe(200)
    const body = (await res.json()) as { items: { id: number; subtaskCount: { total: number } }[]; truncated: boolean }
    expect(body.items.map((t) => t.id)).toEqual([urgent, newer, older])
    expect(body.items[2]?.subtaskCount.total).toBe(1)
    expect(body.truncated).toBe(false)
  })
})

describe('POST /api/tasks/schedule-many', () => {
  it('requires a session', async () => {
    expect((await schedule({ ids: [1], date: TODAY }, false)).status).toBe(401)
  })

  it('validates ids and date range', async () => {
    for (const body of [
      { ids: [], date: TODAY },
      { ids: Array.from({ length: 51 }, (_, i) => i + 1), date: TODAY },
      { ids: [0], date: TODAY },
      { ids: [1] },
      { ids: [1], date: '2026-12-10' },
      { ids: [1], date: '2027-01-11' },
      { ids: [1], date: '2026-02-30' },
    ]) {
      expect((await schedule(body)).status, JSON.stringify(body)).toBe(400)
    }
    expect((await schedule({ ids: [1], date: '2027-01-10' })).status).toBe(200) // dziś + 30
    expect((await schedule({ ids: [999], date: TODAY })).status).toBe(200)
  })

  it('schedules undated tasks, skips done, subtasks and already dated, and undoes with null', async () => {
    const a = await newTask({ title: 'a' })
    const b = await newTask({ title: 'b' })
    const dated = await newTask({ title: 'zaplanowane', date: '2026-12-15' })
    const done = await newTask({ title: 'zrobione' })
    await call(`/api/tasks/${done}/status`, { method: 'PATCH', body: { status: 'done' }, cookie })
    const sub = (await (await call(`/api/tasks/${a}/subtasks`, { method: 'POST', body: { title: 's' }, cookie })).json()) as {
      subtask: { id: number }
    }

    const res = await schedule({ ids: [a, b, dated, done, sub.subtask.id], date: TODAY })
    expect(res.status).toBe(200)
    const body = (await res.json()) as { updated: number; ids: number[] }
    expect(body.updated).toBe(2)
    expect(body.ids.sort((x, y) => x - y)).toEqual([a, b])
    expect((await row(a))?.date).toBe(TODAY)
    expect((await row(dated))?.date).toBe('2026-12-15')
    expect((await row(sub.subtask.id))?.date).toBeNull()

    const undo = await schedule({ ids: [a, b, done, sub.subtask.id], date: null })
    expect(((await undo.json()) as { updated: number }).updated).toBe(2)
    expect((await row(a))?.date).toBeNull()
  })

  it('null clears time and duration; recurring tasks are never touched', async () => {
    const timed = await newTask({ title: 't', date: TODAY, startTime: '09:00', durationMin: 30 })
    const series = await newTask({ title: 'seria', date: TODAY, recurrence: { type: 'daily' } })
    const res = await schedule({ ids: [timed, series], date: null })
    expect(((await res.json()) as { ids: number[] }).ids).toEqual([timed])
    expect(await row(timed)).toEqual({ date: null, startTime: null, durationMin: null })
    expect((await row(series))?.date).toBe(TODAY)
  })
})
