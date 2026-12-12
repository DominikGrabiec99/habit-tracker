import { env } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, createHabit, createTag, createTask, resetDb, seedTask, setupAccount } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z')) // piątek
})
afterEach(() => vi.useRealTimers())

interface Body {
  from: string
  to: string
  today: string
  items: { id: number; title: string; date: string; status: string; startTime: string | null; tagIds: number[] }[]
  tags: { id: number }[]
  habits: { id: number; name: string; days: number }[]
  truncated: boolean
}

const get = (query: string, withCookie = true) => call(`/api/calendar${query}`, { cookie: withCookie ? cookie : undefined })

describe('GET /api/calendar', () => {
  it('requires a session (401)', async () => {
    expect((await get('?from=2026-12-07&to=2026-12-13', false)).status).toBe(401)
  })

  it('returns main tasks (todo and done) with dates in range, with tags; skips subtasks, undated and out of range', async () => {
    const tag = await createTag(cookie)
    const inside = await createTask(cookie, { title: 'W tygodniu', date: '2026-12-09', startTime: '09:00', durationMin: 45, tagIds: [tag.id] })
    const done = await seedTask({ title: 'Zrobione', date: '2026-12-13', status: 'done' })
    await seedTask({ title: 'Przed', date: '2026-12-06' })
    await seedTask({ title: 'Po', date: '2026-12-14' })
    await seedTask({ title: 'Bez daty', date: null })
    await seedTask({ title: 'Podzadanie', date: '2026-12-10', parentId: inside.id })
    const res = await get('?from=2026-12-07&to=2026-12-13')
    expect(res.status).toBe(200)
    const body = (await res.json()) as Body
    expect(body.today).toBe('2026-12-11')
    expect(body.items.map((t) => t.title)).toEqual(['W tygodniu', 'Zrobione'])
    expect(body.items[0]).toMatchObject({ id: inside.id, startTime: '09:00', durationMin: 45, tagIds: [tag.id] })
    expect(body.items[1]?.id).toBe(done)
    expect(body.tags).toHaveLength(1)
    expect(body.truncated).toBe(false)
  })

  it('includes habits due (daily / weekdays, not per_week, not archived) only for ranges up to 7 days', async () => {
    const daily = await createHabit(cookie, { name: 'Codziennie' })
    await createHabit(cookie, { name: 'Pn i śr', schedule: { type: 'weekdays', days: [0, 2] } })
    await createHabit(cookie, { name: 'Raz w tygodniu', schedule: { type: 'per_week', times: 2 } })
    const archived = await createHabit(cookie, { name: 'Archiwalny' })
    await call(`/api/habits/${archived.id}/archive`, { cookie, method: 'POST' })
    const week = (await (await get('?from=2026-12-07&to=2026-12-13')).json()) as Body
    expect(week.habits.map((h) => h.name)).toEqual(['Codziennie', 'Pn i śr'])
    expect(week.habits[0]).toMatchObject({ id: daily.id, days: 127 })
    expect(week.habits[1]?.days).toBe(0b101)
    const month = (await (await get('?from=2026-11-30&to=2027-01-10')).json()) as Body
    expect(month.habits).toEqual([])
  })

  it('accepts exactly 42 days, rejects 43 days, reversed and malformed ranges (400)', async () => {
    expect((await get('?from=2026-11-30&to=2027-01-10')).status).toBe(200)
    for (const q of ['?from=2026-11-30&to=2027-01-11', '?from=2026-12-13&to=2026-12-07', '?from=2026-12-07', '?from=x&to=y', '?from=2026-02-30&to=2026-03-01', '']) {
      const res = await get(q)
      expect(res.status, q).toBe(400)
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR')
    }
  })
})

describe('PATCH /api/tasks/:id/schedule', () => {
  const patch = (id: number | string, body: unknown, withCookie = true) =>
    call(`/api/tasks/${id}/schedule`, { method: 'PATCH', body, cookie: withCookie ? cookie : undefined })

  it('requires a session (401)', async () => {
    expect((await patch(1, { date: '2026-12-12', startTime: null }, false)).status).toBe(401)
  })

  it('changes date and time, keeping the duration', async () => {
    const task = await createTask(cookie, { date: '2026-12-09', startTime: '09:00', durationMin: 90 })
    const res = await patch(task.id, { date: '2026-12-10', startTime: '14:15' })
    expect(res.status).toBe(200)
    expect(((await res.json()) as { task: Record<string, unknown> }).task).toMatchObject({ date: '2026-12-10', startTime: '14:15', durationMin: 90 })
  })

  it('clears duration when the time is removed', async () => {
    const task = await createTask(cookie, { date: '2026-12-09', startTime: '09:00', durationMin: 90 })
    const res = await patch(task.id, { date: '2026-12-09', startTime: null })
    expect(((await res.json()) as { task: Record<string, unknown> }).task).toMatchObject({ startTime: null, durationMin: null })
  })

  it('moving a recurring task changes only that occurrence: no new tasks, rule kept, next occurrence follows the new date', async () => {
    const task = await createTask(cookie, { date: '2026-12-12', recurrence: { type: 'daily' } })
    const res = await patch(task.id, { date: '2026-12-15', startTime: null })
    expect(res.status).toBe(200)
    expect(((await res.json()) as { task: Record<string, unknown> }).task).toMatchObject({ date: '2026-12-15', recurrence: { type: 'daily' } })
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM tasks').first<{ n: number }>()
    expect(count?.n).toBe(1)

    const done = await call(`/api/tasks/${task.id}/status`, { method: 'PATCH', cookie, body: { status: 'done' } })
    const body = (await done.json()) as { spawned: { date: string; recurrence: unknown } | null }
    expect(body.spawned).toMatchObject({ date: '2026-12-16', recurrence: { type: 'daily' } })
  })

  it('validates input (400), 404 for missing task, 400 for subtask', async () => {
    const task = await createTask(cookie, { date: '2026-12-09' })
    expect((await patch(task.id, { date: '2026-02-30', startTime: null })).status).toBe(400)
    expect((await patch(task.id, { date: '2026-12-09', startTime: '25:00' })).status).toBe(400)
    expect((await patch(task.id, { startTime: null })).status).toBe(400)
    expect((await patch(9999, { date: '2026-12-09', startTime: null })).status).toBe(404)
    const sub = await seedTask({ parentId: task.id })
    expect((await patch(sub, { date: '2026-12-09', startTime: null })).status).toBe(400)
  })
})
