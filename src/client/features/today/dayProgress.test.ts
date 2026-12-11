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
})
