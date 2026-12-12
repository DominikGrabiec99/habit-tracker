import { describe, expect, it } from 'vitest'
import type { TodayHabit } from '@/shared/schemas/today'
import { computeDayProgress } from './dayProgress'

function item(status: 'done' | 'partial' | 'skipped' | 'freeze' | null): TodayHabit {
  return {
    id: 1,
    name: 'x',
    icon: 'check',
    color: 'green',
    type: 'bool',
    target: null,
    unit: null,
    step: null,
    schedule: { type: 'daily' },
    log: status ? { status, value: 0 } : null,
    streakBefore: 0,
    streakCapped: false,
    weekDone: 0,
  }
}

describe('computeDayProgress', () => {
  it('is 0/0 without habits', () => {
    expect(computeDayProgress({ habits: { items: [] } })).toEqual({ done: 0, total: 0 })
  })
  it('counts done, excludes freeze from the denominator, treats partial/skipped as not done', () => {
    const items = [item('done'), item('done'), item(null), item('partial'), item('skipped'), item('freeze')]
    expect(computeDayProgress({ habits: { items } })).toEqual({ done: 2, total: 5 })
  })
  it('adds today and overdue tasks (done counts as done)', () => {
    const t = (id: number, status: 'todo' | 'done') => ({
      id,
      title: 'x',
      date: '2026-12-11',
      startTime: null,
      durationMin: null,
      priority: 'normal' as const,
      status,
      completedAt: null,
      recurrence: null,
      tagIds: [],
      subtaskCount: { total: 3, done: 3 },
      hasNotes: false,
      sort: id,
    })
    const tasks = { items: [t(1, 'done'), t(2, 'todo')], overdue: [t(3, 'done')] }
    expect(computeDayProgress({ habits: { items: [item('done'), item(null)] }, tasks })).toEqual({ done: 3, total: 5 })
    expect(computeDayProgress({ habits: { items: [] }, tasks: { items: [], overdue: [] } })).toEqual({ done: 0, total: 0 })
  })
})
