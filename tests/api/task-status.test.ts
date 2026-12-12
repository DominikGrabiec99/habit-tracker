import { env } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, createTag, createTask, resetDb, setupAccount } from '../setup/helpers'

let cookie: string

interface Task {
  id: number
  title: string
  date: string | null
  status: string
  completedAt: string | null
  startTime: string | null
  priority: string
  tagIds: number[]
  recurrence: unknown
  subtaskCount: { total: number; done: number }
  hasNotes: boolean
  sort: number
}
interface StatusBody {
  task: Task
  spawned: Task | null
}

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z')) // piątek
})
afterEach(() => vi.useRealTimers())

async function setStatus(id: number, status: 'todo' | 'done'): Promise<StatusBody> {
  const res = await call(`/api/tasks/${id}/status`, { method: 'PATCH', cookie, body: { status } })
  expect(res.status).toBe(200)
  return (await res.json()) as StatusBody
}

async function taskCount(): Promise<number> {
  const row = await env.DB.prepare('SELECT count(*) AS n FROM tasks WHERE parent_id IS NULL').first<{ n: number }>()
  return row?.n ?? 0
}

describe('PATCH /api/tasks/:id/status', () => {
  it('marks done with completed_at, is idempotent, and reverts', async () => {
    const task = await createTask(cookie, { date: '2026-12-11' })
    const done = await setStatus(task.id, 'done')
    expect(done.task).toMatchObject({ status: 'done', completedAt: '2026-12-11T10:00:00.000Z' })
    expect(done.spawned).toBeNull()

    vi.setSystemTime(new Date('2026-12-11T11:00:00Z'))
    const again = await setStatus(task.id, 'done')
    expect(again.task.completedAt).toBe('2026-12-11T10:00:00.000Z')

    const back = await setStatus(task.id, 'todo')
    expect(back.task).toMatchObject({ status: 'todo', completedAt: null })
    expect((await setStatus(task.id, 'todo')).task.status).toBe('todo')
  })

  it('validates the body and returns 404', async () => {
    const task = await createTask(cookie)
    expect((await call(`/api/tasks/${task.id}/status`, { method: 'PATCH', cookie, body: { status: 'x' } })).status).toBe(400)
    expect((await call('/api/tasks/9999/status', { method: 'PATCH', cookie, body: { status: 'done' } })).status).toBe(404)
  })

  it('subtasks change status without spawning and show up in counts', async () => {
    const task = await createTask(cookie)
    const sub = (await (await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'x' } })).json()) as {
      subtask: { id: number }
    }
    await setStatus(sub.subtask.id, 'done')
    const detail = (await (await call(`/api/tasks/${task.id}`, { cookie })).json()) as { task: Task }
    expect(detail.task.subtaskCount).toEqual({ total: 1, done: 1 })
    // odhaczenie rodzica nie odhacza podzadań
    const sub2 = (await (await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'y' } })).json()) as {
      subtask: { id: number }
    }
    await setStatus(task.id, 'done')
    const after = (await (await call(`/api/tasks/${task.id}`, { cookie })).json()) as { task: Task & { subtasks: { id: number; status: string }[] } }
    expect(after.task.subtasks.find((s) => s.id === sub2.subtask.id)?.status).toBe('todo')
  })

  describe('recurrence', () => {
    it('daily creates the next task for tomorrow, with copied fields', async () => {
      const tag = await createTag(cookie)
      const task = await createTask(cookie, {
        title: 'Leki',
        notes: 'rano',
        date: '2026-12-11',
        startTime: '08:00',
        durationMin: 15,
        priority: 'high',
        tagIds: [tag.id],
        recurrence: { type: 'daily' },
      })
      const { task: done, spawned } = await setStatus(task.id, 'done')
      expect(done.status).toBe('done')
      expect(spawned).toMatchObject({
        title: 'Leki',
        date: '2026-12-12',
        startTime: '08:00',
        priority: 'high',
        status: 'todo',
        completedAt: null,
        hasNotes: true,
        tagIds: [tag.id],
        recurrence: { type: 'daily' },
      })
      expect(spawned?.id).not.toBe(task.id)
    })

    it('an overdue daily task (-3 days) spawns tomorrow, not in the past', async () => {
      const task = await createTask(cookie, { date: '2026-12-08', recurrence: { type: 'daily' } })
      expect((await setStatus(task.id, 'done')).spawned?.date).toBe('2026-12-12')
    })

    it('a future task spawns after its own date', async () => {
      const task = await createTask(cookie, { date: '2026-12-20', recurrence: { type: 'daily' } })
      expect((await setStatus(task.id, 'done')).spawned?.date).toBe('2026-12-21')
    })

    it('weekdays Mon/Wed/Fri on a Friday spawns Monday', async () => {
      const task = await createTask(cookie, { date: '2026-12-11', recurrence: { type: 'weekdays', days: [0, 2, 4] } })
      expect((await setStatus(task.id, 'done')).spawned?.date).toBe('2026-12-14')
    })

    it('weekly on the same weekday spawns next week', async () => {
      const task = await createTask(cookie, { date: '2026-12-11', recurrence: { type: 'weekly', day: 4 } })
      const { spawned } = await setStatus(task.id, 'done')
      expect(spawned).toMatchObject({ date: '2026-12-18', recurrence: { type: 'weekly', day: 4 } })
    })

    it('monthly 31st clamps to month end without drift', async () => {
      vi.setSystemTime(new Date('2026-01-31T10:00:00Z'))
      const task = await createTask(cookie, { date: '2026-01-31', recurrence: { type: 'monthly', monthDay: 31 } })
      const feb = (await setStatus(task.id, 'done')).spawned
      expect(feb?.date).toBe('2026-02-28')
      vi.setSystemTime(new Date('2026-02-28T10:00:00Z'))
      const mar = (await setStatus(feb?.id ?? 0, 'done')).spawned
      expect(mar?.date).toBe('2026-03-31')
    })

    it('monthly 29 spawns 29 Feb in a leap year', async () => {
      const task = await createTask(cookie, { date: '2028-01-29', recurrence: { type: 'monthly', monthDay: 29 } })
      expect((await setStatus(task.id, 'done')).spawned?.date).toBe('2028-02-29')
    })

    it('copies subtasks (as todo) and tags', async () => {
      const tag = await createTag(cookie)
      const task = await createTask(cookie, { date: '2026-12-11', recurrence: { type: 'daily' }, tagIds: [tag.id] })
      const a = (await (await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'A' } })).json()) as { subtask: { id: number } }
      await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'B' } })
      await setStatus(a.subtask.id, 'done')
      const { spawned } = await setStatus(task.id, 'done')
      expect(spawned?.subtaskCount).toEqual({ total: 2, done: 0 })
      expect(spawned?.tagIds).toEqual([tag.id])
      const detail = (await (await call(`/api/tasks/${spawned?.id}`, { cookie })).json()) as {
        task: { subtasks: { title: string; status: string }[] }
      }
      expect(detail.task.subtasks.map((s) => `${s.title}:${s.status}`)).toEqual(['A:todo', 'B:todo'])
    })

    it('marking done twice never creates a second successor', async () => {
      const task = await createTask(cookie, { date: '2026-12-11', recurrence: { type: 'daily' } })
      await setStatus(task.id, 'done')
      await setStatus(task.id, 'done')
      expect(await taskCount()).toBe(2)
    })

    it('reverting deletes an open successor (with its subtasks), and a new done spawns again', async () => {
      const task = await createTask(cookie, { date: '2026-12-11', recurrence: { type: 'daily' } })
      await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'A' } })
      const first = (await setStatus(task.id, 'done')).spawned
      await setStatus(task.id, 'todo')
      expect(await taskCount()).toBe(1)
      const all = await env.DB.prepare('SELECT count(*) AS n FROM tasks').first<{ n: number }>()
      expect(all?.n).toBe(2) // zadanie + jego podzadanie; kopia podzadania zniknęła kaskadowo
      const second = (await setStatus(task.id, 'done')).spawned
      expect(second?.id).not.toBe(first?.id)
      expect(await taskCount()).toBe(2)
    })

    it('reverting keeps a successor that is already done', async () => {
      const task = await createTask(cookie, { date: '2026-12-11', recurrence: { type: 'daily' } })
      const next = (await setStatus(task.id, 'done')).spawned
      await setStatus(next?.id ?? 0, 'done')
      expect(await taskCount()).toBe(3)
      await setStatus(task.id, 'todo')
      expect(await taskCount()).toBe(3)
    })

    it('copies subtasks and tags to the successor, and two concurrent "done" create exactly one successor', async () => {
      const tag = await createTag(cookie)
      const task = await createTask(cookie, { date: '2026-12-11', recurrence: { type: 'daily' }, tagIds: [tag.id] })
      await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'A' } })
      await call(`/api/tasks/${task.id}/subtasks`, { cookie, body: { title: 'B' } })
      await Promise.all([setStatus(task.id, 'done'), setStatus(task.id, 'done')])
      expect(await taskCount()).toBe(2)
      const successor = await env.DB.prepare('SELECT id FROM tasks WHERE parent_id IS NULL AND id != ?').bind(task.id).first<{ id: number }>()
      const subs = await env.DB.prepare('SELECT title FROM tasks WHERE parent_id = ? ORDER BY sort').bind(successor?.id ?? 0).all<{ title: string }>()
      expect(subs.results.map((r) => r.title)).toEqual(['A', 'B'])
      const tags = await env.DB.prepare('SELECT count(*) AS n FROM task_tags WHERE task_id = ?').bind(successor?.id ?? 0).first<{ n: number }>()
      expect(tags?.n).toBe(1)
      const link = await env.DB.prepare('SELECT next_task_id AS n FROM tasks WHERE id = ?').bind(task.id).first<{ n: number }>()
      expect(link?.n).toBe(successor?.id)
    })

    it('tasks without recurrence do not spawn', async () => {
      const task = await createTask(cookie, { date: '2026-12-11' })
      await setStatus(task.id, 'done')
      expect(await taskCount()).toBe(1)
    })
  })
})
