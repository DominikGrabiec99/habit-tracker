import { describe, expect, it } from 'vitest'
import type { GoalDto, GoalsResponse } from '@/shared/schemas/goals'
import type { TodayResponse } from '@/shared/schemas/today'
import { patchGoalsResponse, patchTodayGoal, withGoalStatus, withProgressValue } from './hooks'

function goal(over: Partial<GoalDto> = {}): GoalDto {
  return {
    id: 1, title: 'Cel', period: 'week', periodStart: '2026-12-07', periodEnd: '2026-12-13', parentId: null, parentTitle: null,
    targetValue: 10, unit: null, source: 'manual', habitId: null, habitName: null, status: 'todo', value: 4, progress: 40, done: false,
    measurable: true, childCount: 0, taskCount: { total: 0, done: 0 }, ...over,
  }
}

describe('withProgressValue', () => {
  it('recomputes percent and done for manual goals, capping at 100', () => {
    expect(withProgressValue(goal(), 5)).toMatchObject({ value: 5, progress: 50, done: false })
    expect(withProgressValue(goal(), 10)).toMatchObject({ progress: 100, done: true })
    expect(withProgressValue(goal(), 25)).toMatchObject({ progress: 100, done: true })
    expect(withProgressValue(goal(), 0)).toMatchObject({ progress: 0 })
  })
  it('leaves automatic goals untouched', () => {
    const auto = goal({ source: 'habit' })
    expect(withProgressValue(auto, 9)).toBe(auto)
  })
})

describe('withGoalStatus', () => {
  it('done forces 100%', () => {
    expect(withGoalStatus(goal({ measurable: false, targetValue: null, progress: 0 }), 'done')).toMatchObject({ status: 'done', progress: 100, done: true })
  })
  it('todo on a plain goal goes back to 0, on a manual numeric one to its value', () => {
    expect(withGoalStatus(goal({ measurable: false, targetValue: null, status: 'done', progress: 100, done: true }), 'todo')).toMatchObject({ progress: 0, done: false })
    expect(withGoalStatus(goal({ status: 'done', progress: 100, done: true }), 'todo')).toMatchObject({ progress: 40, done: false })
  })
})

describe('patchers', () => {
  it('patches items and parents of a list response', () => {
    const data: GoalsResponse = { period: 'week', start: '2026-12-07', end: '2026-12-13', items: [goal({ id: 1 }), goal({ id: 2 })], parents: [goal({ id: 3 })], truncated: false }
    const next = patchGoalsResponse(data, 3, (g) => ({ ...g, title: 'Nowy' }))
    expect(next.parents[0]?.title).toBe('Nowy')
    expect(next.items.map((g) => g.title)).toEqual(['Cel', 'Cel'])
  })

  it('patches a day goal and its Top 3 row in the Today response', () => {
    const today = {
      date: '2026-12-11',
      habits: { items: [] },
      tasks: { items: [], overdue: [], tags: [] },
      plan: { items: [{ position: 1, kind: 'goal', id: 1, title: 'Cel', done: false }] },
      goals: { items: [goal({ id: 1, measurable: false, targetValue: null })] },
      journal: null,
    } satisfies TodayResponse
    const next = patchTodayGoal(today, 1, (g) => withGoalStatus(g, 'done'))
    expect(next.goals.items[0]?.done).toBe(true)
    expect(next.plan.items[0]?.done).toBe(true)
  })
})
