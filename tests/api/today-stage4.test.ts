import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, createGoal, createTask, resetDb, setupAccount } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z'))
})
afterEach(() => vi.useRealTimers())

interface Today {
  date: string
  plan: { items: { kind: string; id: number; done: boolean }[] }
  goals: { items: { id: number; title: string; progress: number }[] }
  journal: { date: string; mood: number | null } | null
}

describe('GET /api/today (stage 4 keys)', () => {
  it('returns empty plan, goals and journal when nothing is set', async () => {
    const body = (await (await call('/api/today', { cookie })).json()) as Today
    expect(body.plan).toEqual({ items: [] })
    expect(body.goals).toEqual({ items: [] })
    expect(body.journal).toBeNull()
  })

  it('returns Top 3, only today day goals and today journal entry', async () => {
    const task = await createTask(cookie, { title: 'Zadanie', date: '2026-12-11' })
    const today = await createGoal(cookie, { title: 'Dziś', period: 'day', periodStart: '2026-12-11', targetValue: 2 })
    await createGoal(cookie, { title: 'Jutro', period: 'day', periodStart: '2026-12-12' })
    await createGoal(cookie, { title: 'Tydzień', period: 'week', periodStart: '2026-12-07' })
    await call('/api/plan/2026-12-11', { cookie, method: 'PUT', body: { items: [{ taskId: task.id }] } })
    await call('/api/journal/2026-12-11', { cookie, method: 'PUT', body: { mood: 4 } })
    await call('/api/journal/2026-12-10', { cookie, method: 'PUT', body: { mood: 1 } })
    const body = (await (await call('/api/today', { cookie })).json()) as Today
    expect(body.plan.items).toMatchObject([{ kind: 'task', id: task.id, done: false }])
    expect(body.goals.items.map((g) => g.id)).toEqual([today.id])
    expect(body.journal).toMatchObject({ date: '2026-12-11', mood: 4 })
  })
})
