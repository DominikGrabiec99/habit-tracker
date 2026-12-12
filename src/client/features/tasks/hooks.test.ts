import { describe, expect, it } from 'vitest'
import type { TodayResponse } from '@/shared/schemas/today'
import type { TaskDetailDto, TaskDto, TasksListResponse } from '@/shared/schemas/tasks'
import { adjustSubtaskDone, patchDonePages, patchOpenList, patchToday, setSubtaskStatus, withStatus } from './hooks'

function task(id: number, status: 'todo' | 'done' = 'todo'): TaskDto {
  return {
    id,
    title: `t${id}`,
    date: '2026-12-11',
    startTime: null,
    durationMin: null,
    priority: 'normal',
    status,
    completedAt: status === 'done' ? '2026-12-11T08:00:00.000Z' : null,
    recurrence: null,
    tagIds: [],
    subtaskCount: { total: 2, done: 1 },
    hasNotes: false,
    goalId: null, projectId: null,
    sort: id,
  }
}
const NOW = '2026-12-11T10:00:00.000Z'

describe('withStatus', () => {
  it('sets completedAt on done (keeping an existing one) and clears it on todo', () => {
    expect(withStatus(task(1), 'done', NOW)).toMatchObject({ status: 'done', completedAt: NOW })
    expect(withStatus(task(1, 'done'), 'done', NOW).completedAt).toBe('2026-12-11T08:00:00.000Z')
    expect(withStatus(task(1, 'done'), 'todo', NOW)).toMatchObject({ status: 'todo', completedAt: null })
  })
})

describe('cache patches', () => {
  it('patchToday changes only the matching task in items and overdue', () => {
    const data: TodayResponse = { date: '2026-12-11', habits: { items: [] }, tasks: { items: [task(1), task(2)], overdue: [task(3)], tags: [] }, plan: { items: [] }, goals: { items: [] }, journal: null }
    const next = patchToday(data, 3, (t) => withStatus(t, 'done', NOW))
    expect(next.tasks.overdue[0]?.status).toBe('done')
    expect(next.tasks.items.map((t) => t.status)).toEqual(['todo', 'todo'])
    expect(data.tasks.overdue[0]?.status).toBe('todo')
  })

  it('patchToday with a status also flips the Top 3 row of that task', () => {
    const data: TodayResponse = {
      date: '2026-12-11',
      habits: { items: [] },
      tasks: { items: [task(1)], overdue: [] },
      plan: { items: [{ position: 1, kind: 'task', id: 1, title: 't1', done: false }, { position: 2, kind: 'goal', id: 1, title: 'g', done: false }] },
      goals: { items: [] },
      journal: null,
    } as unknown as TodayResponse
    const next = patchToday(data, 1, (t) => withStatus(t, 'done', NOW), 'done')
    expect(next.plan.items.map((i) => i.done)).toEqual([true, false])
    expect(patchToday(data, 1, (t) => t).plan).toBe(data.plan)
  })

  it('patchOpenList and patchDonePages patch by id', () => {
    const list: TasksListResponse = { today: '2026-12-11', items: [task(1), task(2)], tags: [], truncated: false }
    expect(patchOpenList(list, 2, (t) => withStatus(t, 'done', NOW)).items.map((t) => t.status)).toEqual(['todo', 'done'])
    const pages = { pages: [{ items: [task(5, 'done')], tags: [], nextCursor: null }], pageParams: [null] }
    expect(patchDonePages(pages, 5, (t) => withStatus(t, 'todo', NOW)).pages[0]?.items[0]?.status).toBe('todo')
  })

  it('setSubtaskStatus recounts and adjustSubtaskDone clamps', () => {
    const detail: TaskDetailDto = {
      ...task(1),
      notes: null,
      subtaskCount: { total: 2, done: 0 },
      subtasks: [
        { id: 10, title: 'a', status: 'todo', sort: 1 },
        { id: 11, title: 'b', status: 'todo', sort: 2 },
      ],
    }
    const next = setSubtaskStatus(detail, 10, 'done')
    expect(next.subtaskCount).toEqual({ total: 2, done: 1 })
    expect(next.subtasks[0]?.status).toBe('done')
    expect(adjustSubtaskDone(task(1), 5).subtaskCount.done).toBe(2)
    expect(adjustSubtaskDone(task(1), -5).subtaskCount.done).toBe(0)
  })
})
