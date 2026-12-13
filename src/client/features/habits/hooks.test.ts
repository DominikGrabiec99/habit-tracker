import { describe, expect, it } from 'vitest'
import type { TodayHabit } from '@/shared/schemas/today'
import { applyLogAction, withOptimisticLog } from './hooks'

const bool = { type: 'bool', target: null, step: null } as const
const water = { type: 'quantity', target: 2000, step: 250 } as const

describe('applyLogAction', () => {
  it('toggles a bool habit', () => {
    expect(applyLogAction(bool, null, { type: 'toggle' })).toEqual({ status: 'done', value: 1 })
    expect(applyLogAction(bool, { status: 'done', value: 1 }, { type: 'toggle' })).toBeNull()
    expect(applyLogAction(bool, { status: 'skipped', value: 0 }, { type: 'toggle' })).toEqual({ status: 'done', value: 1 })
    expect(applyLogAction(bool, { status: 'freeze', value: 0 }, { type: 'toggle' })).toEqual({ status: 'done', value: 1 })
  })

  it('increments a quantity habit by the step, partial until the target', () => {
    expect(applyLogAction(water, null, { type: 'increment' })).toEqual({ status: 'partial', value: 250 })
    expect(applyLogAction(water, { status: 'partial', value: 1750 }, { type: 'increment' })).toEqual({ status: 'done', value: 2000 })
    expect(applyLogAction(water, { status: 'done', value: 2000 }, { type: 'increment' })).toEqual({ status: 'done', value: 2250 })
  })

  it('starts from zero after skipped/freeze and rounds decimals', () => {
    expect(applyLogAction(water, { status: 'skipped', value: 0 }, { type: 'increment' })).toEqual({ status: 'partial', value: 250 })
    const liters = { type: 'quantity', target: 2, step: 0.1 } as const
    expect(applyLogAction(liters, { status: 'partial', value: 0.2 }, { type: 'increment' })).toEqual({ status: 'partial', value: 0.3 })
  })

  it('set / status / clear', () => {
    expect(applyLogAction(water, null, { type: 'set', value: 0 })).toBeNull()
    expect(applyLogAction(water, null, { type: 'set', value: 2500 })).toEqual({ status: 'done', value: 2500 })
    expect(applyLogAction(water, null, { type: 'status', status: 'freeze' })).toEqual({ status: 'freeze', value: 0 })
    expect(applyLogAction(water, { status: 'done', value: 2000 }, { type: 'clear' })).toBeNull()
  })
})

describe('withOptimisticLog', () => {
  const habit: TodayHabit = {
    id: 1,
    name: 'x',
    icon: 'check',
    color: 'green',
    type: 'bool',
    target: null,
    unit: null,
    step: null,
    schedule: { type: 'daily' },
    log: { status: 'skipped', value: 0 },
    streakBefore: 0,
    streakCapped: false,
    weekDone: 0,
    progression: null,
  }

  it('marks the streak stale when a skipped day becomes done (server zeroed streakBefore)', () => {
    expect(withOptimisticLog(habit, { status: 'done', value: 1 })).toMatchObject({ log: { status: 'done' }, streakStale: true })
  })
  it('keeps the flag on later optimistic changes until fresh data replaces the habit', () => {
    const stale = withOptimisticLog(habit, { status: 'done', value: 1 })
    expect(withOptimisticLog(stale, null).streakStale).toBe(true)
  })
  it('does not mark anything for ordinary changes or skipped → skipped', () => {
    expect(withOptimisticLog({ ...habit, log: null }, { status: 'done', value: 1 }).streakStale).toBeUndefined()
    expect(withOptimisticLog(habit, { status: 'skipped', value: 0 }).streakStale).toBeUndefined()
  })
})
