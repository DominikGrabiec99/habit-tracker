import { describe, expect, it } from 'vitest'
import { candidateKey, planCandidates, toPlanInput } from './planCandidates'
import type { TodayResponse } from '@/shared/schemas/today'

const task = (id: number, status: 'todo' | 'done') => ({ id, title: `t${id}`, status }) as TodayResponse['tasks']['items'][number]
const goal = (id: number, measurable: boolean, status: 'todo' | 'done' = 'todo') =>
  ({ id, title: `g${id}`, measurable, status }) as TodayResponse['goals']['items'][number]

describe('planCandidates', () => {
  it('offers open tasks (today and overdue) and plain open day goals', () => {
    const result = planCandidates({
      tasks: { items: [task(1, 'todo'), task(2, 'done')], overdue: [task(3, 'todo')], tags: [] },
      goals: { items: [goal(1, false), goal(2, true), goal(3, false, 'done')] },
      plan: { items: [] },
    })
    expect(result.tasks.map((c) => c.key)).toEqual(['t1', 't3'])
    expect(result.goals.map((c) => c.key)).toEqual(['g1'])
  })

  it('keeps already chosen items even when they are done or measurable', () => {
    const result = planCandidates({
      tasks: { items: [task(2, 'done')], overdue: [], tags: [] },
      goals: { items: [goal(2, true)] },
      plan: { items: [{ position: 1, kind: 'task', id: 2, title: 't2', done: true }, { position: 2, kind: 'goal', id: 2, title: 'g2', done: false }] },
    })
    expect(result.tasks.map((c) => c.key)).toEqual(['t2'])
    expect(result.goals.map((c) => c.key)).toEqual(['g2'])
  })

  it('maps selected keys to API input, in order and capped at 3', () => {
    expect(toPlanInput([candidateKey('goal', 4), candidateKey('task', 2)])).toEqual({ items: [{ goalId: 4 }, { taskId: 2 }] })
    expect(toPlanInput(['t1', 't2', 't3', 't4']).items).toHaveLength(3)
    expect(toPlanInput(['x9', 'tabc'])).toEqual({ items: [] })
  })
})
