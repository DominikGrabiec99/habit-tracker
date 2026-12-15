import { env } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDb } from '@/db/client'
import { replacePlan } from '@/db/queries/plan'
import { call, createGoal, createTask, resetDb, setupAccount } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z'))
})
afterEach(() => vi.useRealTimers())

interface Plan {
  date: string
  items: { position: number; kind: 'task' | 'goal'; id: number; title: string; done: boolean }[]
}

const put = (date: string, body: unknown) => call(`/api/plan/${date}`, { cookie, method: 'PUT', body })

describe('/api/plan/:date', () => {
  it('requires a session (401)', async () => {
    expect((await call('/api/plan/2026-12-11')).status).toBe(401)
    expect((await call('/api/plan/2026-12-11', { method: 'PUT', body: { items: [] } })).status).toBe(401)
  })

  it('GET returns an empty plan', async () => {
    const res = await call('/api/plan/2026-12-11', { cookie })
    expect(await res.json()).toEqual({ date: '2026-12-11', items: [] })
  })

  it('PUT stores tasks and day goals in order and replaces the previous plan', async () => {
    const a = await createTask(cookie, { title: 'A', date: '2026-12-11' })
    const b = await createTask(cookie, { title: 'B', date: '2026-12-11' })
    const goal = await createGoal(cookie, { title: 'Cel dnia', period: 'day', periodStart: '2026-12-11' })
    const res = await put('2026-12-11', { items: [{ goalId: goal.id }, { taskId: b.id }, { taskId: a.id }] })
    expect(res.status).toBe(200)
    const plan = (await res.json()) as Plan
    expect(plan.items.map((i) => [i.position, i.kind, i.title])).toEqual([
      [1, 'goal', 'Cel dnia'],
      [2, 'task', 'B'],
      [3, 'task', 'A'],
    ])
    const replaced = (await (await put('2026-12-11', { items: [{ taskId: a.id }] })).json()) as Plan
    expect(replaced.items).toHaveLength(1)
    expect(((await (await call('/api/plan/2026-12-11', { cookie })).json()) as Plan).items.map((i) => i.id)).toEqual([a.id])
    expect(((await (await put('2026-12-11', { items: [] })).json()) as Plan).items).toEqual([])
  })

  it('reports done state of tasks and goals', async () => {
    const task = await createTask(cookie, { title: 'A', date: '2026-12-11' })
    const goal = await createGoal(cookie, { period: 'day', periodStart: '2026-12-11' })
    await put('2026-12-11', { items: [{ taskId: task.id }, { goalId: goal.id }] })
    await call(`/api/tasks/${task.id}/status`, { cookie, method: 'PATCH', body: { status: 'done' } })
    await call(`/api/goals/${goal.id}/status`, { cookie, method: 'PATCH', body: { status: 'done' } })
    const plan = (await (await call('/api/plan/2026-12-11', { cookie })).json()) as Plan
    expect(plan.items.map((i) => i.done)).toEqual([true, true])
  })

  it('validates: max 3, duplicates, unknown ids, subtasks, goals of another day or period, bad dates', async () => {
    const tasks = [] as { id: number }[]
    for (const t of ['A', 'B', 'C', 'D']) tasks.push(await createTask(cookie, { title: t }))
    const [a, b, c, d] = tasks as [{ id: number }, { id: number }, { id: number }, { id: number }]
    expect((await put('2026-12-11', { items: [a, b, c, d].map((t) => ({ taskId: t.id })) })).status).toBe(400)
    expect((await put('2026-12-11', { items: [{ taskId: a.id }, { taskId: a.id }] })).status).toBe(400)
    expect((await put('2026-12-11', { items: [{ taskId: 999 }] })).status).toBe(400)
    expect((await put('2026-12-11', { items: [{ taskId: a.id, goalId: 1 }] })).status).toBe(400)
    expect((await put('2026-12-11', { items: 'x' })).status).toBe(400)
    const sub = (await (await call(`/api/tasks/${a.id}/subtasks`, { cookie, body: { title: 's' } })).json()) as { subtask: { id: number } }
    expect((await put('2026-12-11', { items: [{ taskId: sub.subtask.id }] })).status).toBe(400)
    const otherDay = await createGoal(cookie, { period: 'day', periodStart: '2026-12-12' })
    const week = await createGoal(cookie, { period: 'week', periodStart: '2026-12-07' })
    expect((await put('2026-12-11', { items: [{ goalId: otherDay.id }] })).status).toBe(400)
    expect((await put('2026-12-11', { items: [{ goalId: week.id }] })).status).toBe(400)
    expect((await put('2026-02-30', { items: [] })).status).toBe(400)
    expect((await call('/api/plan/nie-data', { cookie })).status).toBe(400)
  })

  it('names both reasons in the message: the task does not exist or is a subtask', async () => {
    const res = await put('2026-12-11', { items: [{ taskId: 999 }] })
    const body = (await res.json()) as { error: { message: string; field?: string } }
    expect(body.error.message).toBe('Któreś z wybranych zadań nie istnieje lub jest podzadaniem.')
    expect(body.error.field).toBe('items')
  })

  describe('replacePlan (atomic existence check + write)', () => {
    it('writes nothing, keeps the old plan and does not throw when a task vanished after validation', async () => {
      const kept = await createTask(cookie, { title: 'Zostaje', date: '2026-12-11' })
      const gone = await createTask(cookie, { title: 'Znika', date: '2026-12-11' })
      await put('2026-12-11', { items: [{ taskId: kept.id }] })
      await call(`/api/tasks/${gone.id}`, { cookie, method: 'DELETE' })

      // Wyścig: walidacja przeszła, zadanie zniknęło przed zapisem — dawniej FK → 500 i częściowo wyczyszczony plan.
      const db = getDb(env.DB)
      const result = await replacePlan(db, '2026-12-11', [{ taskId: gone.id }, { taskId: kept.id }])
      expect(result).toEqual({ inserted: 0 })
      const plan = (await (await call('/api/plan/2026-12-11', { cookie })).json()) as Plan
      expect(plan.items.map((i) => i.id)).toEqual([kept.id])
    })

    it('replaces the plan when everything exists, and clears it for an empty list', async () => {
      const a = await createTask(cookie, { title: 'A', date: '2026-12-11' })
      const goal = await createGoal(cookie, { period: 'day', periodStart: '2026-12-11' })
      const db = getDb(env.DB)
      expect(await replacePlan(db, '2026-12-11', [{ goalId: goal.id }, { taskId: a.id }])).toEqual({ inserted: 2 })
      const plan = (await (await call('/api/plan/2026-12-11', { cookie })).json()) as Plan
      expect(plan.items.map((i) => [i.position, i.kind])).toEqual([[1, 'goal'], [2, 'task']])
      expect(await replacePlan(db, '2026-12-11', [])).toEqual({ inserted: 0 })
      expect(((await (await call('/api/plan/2026-12-11', { cookie })).json()) as Plan).items).toEqual([])
    })

    it('treats a subtask as missing (only main tasks can be planned)', async () => {
      const parent = await createTask(cookie, { title: 'P', date: '2026-12-11' })
      const sub = (await (await call(`/api/tasks/${parent.id}/subtasks`, { cookie, body: { title: 's' } })).json()) as { subtask: { id: number } }
      expect(await replacePlan(getDb(env.DB), '2026-12-11', [{ taskId: sub.subtask.id }])).toEqual({ inserted: 0 })
    })
  })

  it('accepts days from today up to 30 days ahead (Warsaw day)', async () => {
    expect((await put('2026-12-12', { items: [] })).status).toBe(200)
    expect((await put('2026-12-13', { items: [] })).status).toBe(200)
    expect((await put('2027-01-10', { items: [] })).status).toBe(200)
    expect((await put('2026-12-10', { items: [] })).status).toBe(400)
    expect((await put('2027-01-11', { items: [] })).status).toBe(400)
    vi.setSystemTime(new Date('2026-12-11T23:30:00Z')) // w Warszawie już 12 grudnia
    expect((await put('2027-01-11', { items: [] })).status).toBe(200)
    expect((await put('2026-12-11', { items: [] })).status).toBe(400)
  })

  describe('GET /api/plan/:date/candidates', () => {
    const candidates = (date: string, withCookie = true) => call(`/api/plan/${date}/candidates`, withCookie ? { cookie } : {})

    it('requires a session (401)', async () => {
      expect((await candidates('2026-12-13', false)).status).toBe(401)
    })

    it('returns tasks and day goals of that day plus the current plan', async () => {
      const a = await createTask(cookie, { title: 'Na poniedziałek', date: '2026-12-14' })
      await createTask(cookie, { title: 'Inny dzień', date: '2026-12-15' })
      await createTask(cookie, { title: 'Bez daty' })
      const goal = await createGoal(cookie, { title: 'Cel pon.', period: 'day', periodStart: '2026-12-14' })
      await put('2026-12-14', { items: [{ taskId: a.id }] })
      const res = await candidates('2026-12-14')
      expect(res.status).toBe(200)
      const body = (await res.json()) as {
        date: string
        plan: { items: { id: number }[] }
        tasks: { items: { title: string }[]; overdue: unknown[] }
        goals: { items: { id: number }[] }
      }
      expect(body.date).toBe('2026-12-14')
      expect(body.tasks.items.map((t) => t.title)).toEqual(['Na poniedziałek'])
      expect(body.goals.items.map((g) => g.id)).toEqual([goal.id])
      expect(body.plan.items.map((i) => i.id)).toEqual([a.id])
    })

    it('rejects past days, days beyond +30 and malformed dates (400)', async () => {
      expect((await candidates('2026-12-10')).status).toBe(400)
      expect((await candidates('2027-01-11')).status).toBe(400)
      expect((await candidates('nie-data')).status).toBe(400)
    })
  })

  it('removing a task or goal drops it from the plan', async () => {
    const task = await createTask(cookie, { title: 'A', date: '2026-12-11' })
    const goal = await createGoal(cookie, { period: 'day', periodStart: '2026-12-11' })
    await put('2026-12-11', { items: [{ taskId: task.id }, { goalId: goal.id }] })
    await call(`/api/tasks/${task.id}`, { cookie, method: 'DELETE' })
    await call(`/api/goals/${goal.id}`, { cookie, method: 'DELETE' })
    expect(((await (await call('/api/plan/2026-12-11', { cookie })).json()) as Plan).items).toEqual([])
  })
})
