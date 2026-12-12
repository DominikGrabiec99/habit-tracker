import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, createTask, resetDb, seedTask, setupAccount } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z')) // piątek
})
afterEach(() => vi.useRealTimers())

interface Task {
  id: number
  date: string | null
  startTime: string | null
  status: string
}

async function get(id: number): Promise<Task> {
  return ((await (await call(`/api/tasks/${id}`, { cookie })).json()) as { task: Task }).task
}

describe('POST /api/tasks/:id/move-to-tomorrow', () => {
  it('moves overdue, undated and future tasks to tomorrow, keeping the start time', async () => {
    const overdue = await createTask(cookie, { date: '2026-12-01', startTime: '09:00' })
    const undated = await createTask(cookie)
    const future = await createTask(cookie, { date: '2026-12-30' })
    for (const t of [overdue, undated, future]) {
      const res = await call(`/api/tasks/${t.id}/move-to-tomorrow`, { cookie, method: 'POST' })
      expect(res.status).toBe(200)
      expect(((await res.json()) as { task: Task }).task.date).toBe('2026-12-12')
    }
    expect((await get(overdue.id)).startTime).toBe('09:00')
  })

  it('rejects done tasks and subtasks (400), 404 when missing', async () => {
    const task = await createTask(cookie, { date: '2026-12-11' })
    const sub = (await (await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'x' } })).json()) as { subtask: { id: number } }
    const done = await seedTask({ status: 'done', date: '2026-12-11' })
    expect((await call(`/api/tasks/${done}/move-to-tomorrow`, { cookie, method: 'POST' })).status).toBe(400)
    expect((await call(`/api/tasks/${sub.subtask.id}/move-to-tomorrow`, { cookie, method: 'POST' })).status).toBe(400)
    expect((await call('/api/tasks/9999/move-to-tomorrow', { cookie, method: 'POST' })).status).toBe(404)
  })

  it('uses the Warsaw day: 23:30 UTC on 11 Dec is already 12 Dec -> tomorrow is 13 Dec', async () => {
    vi.setSystemTime(new Date('2026-12-11T23:30:00Z'))
    const task = await createTask(cookie, { date: '2026-12-12' })
    const res = await call(`/api/tasks/${task.id}/move-to-tomorrow`, { cookie, method: 'POST' })
    expect(((await res.json()) as { task: Task }).task.date).toBe('2026-12-13')
  })
})

describe('POST /api/tasks/move-to-tomorrow', () => {
  async function seed() {
    const overdue = await seedTask({ date: '2026-12-09' })
    const today = await seedTask({ date: '2026-12-11' })
    const future = await seedTask({ date: '2026-12-20' })
    const undated = await seedTask({ date: null })
    const done = await seedTask({ date: '2026-12-10', status: 'done' })
    const parent = await seedTask({ date: '2026-12-09' })
    const sub = await seedTask({ parentId: parent, date: '2026-12-09' })
    return { overdue, today, future, undated, done, parent, sub }
  }

  it('scope overdue moves only open overdue main tasks', async () => {
    const ids = await seed()
    const res = await call('/api/tasks/move-to-tomorrow', { cookie, body: { scope: 'overdue' } })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ moved: 2, date: '2026-12-12' })
    expect((await get(ids.overdue)).date).toBe('2026-12-12')
    expect((await get(ids.parent)).date).toBe('2026-12-12')
    expect((await get(ids.today)).date).toBe('2026-12-11')
    expect((await get(ids.done)).date).toBe('2026-12-10')
    expect((await get(ids.sub)).date).toBe('2026-12-09')
    expect((await get(ids.future)).date).toBe('2026-12-20')
    expect((await get(ids.undated)).date).toBeNull()
  })

  it('scope today_and_overdue (default) also moves today but not done, subtasks, future or undated', async () => {
    const ids = await seed()
    const res = await call('/api/tasks/move-to-tomorrow', { cookie, body: {} })
    expect(await res.json()).toEqual({ moved: 3, date: '2026-12-12' })
    expect((await get(ids.today)).date).toBe('2026-12-12')
    expect((await get(ids.done)).date).toBe('2026-12-10')
    expect((await get(ids.sub)).date).toBe('2026-12-09')
    expect((await get(ids.future)).date).toBe('2026-12-20')
    expect((await get(ids.undated)).date).toBeNull()
  })

  it('rejects an invalid scope (400) and returns moved: 0 when nothing matches', async () => {
    expect((await call('/api/tasks/move-to-tomorrow', { cookie, body: { scope: 'all' } })).status).toBe(400)
    const res = await call('/api/tasks/move-to-tomorrow', { cookie, body: {} })
    expect(await res.json()).toEqual({ moved: 0, date: '2026-12-12' })
  })
})
