import { describe, expect, it } from 'vitest'
import type { TodayHabit } from '@/shared/schemas/today'
import { progressText } from './habitProgress'

const base: TodayHabit = {
  id: 1,
  name: 'x',
  icon: 'check',
  color: 'green',
  type: 'bool',
  target: null,
  unit: null,
  step: null,
  schedule: { type: 'daily' },
  log: null,
  streakBefore: 4,
  streakCapped: false,
  weekDone: 0,
  progression: null,
}

describe('progressText', () => {
  it('adds today to the streak once done', () => {
    expect(progressText(base, false, '2026-12-11')).toBe('Seria: 4 dni')
    expect(progressText(base, true, '2026-12-11')).toBe('Seria: 5 dni')
  })
  it('hides a misleading "Seria: 1" after skipped → done until fresh data arrives', () => {
    const afterSkip = { ...base, streakBefore: 0, streakStale: true }
    expect(progressText(afterSkip, true, '2026-12-11')).toBeNull()
    expect(progressText({ ...base, streakBefore: 0 }, true, '2026-12-11')).toBe('Seria: 1 dzień')
  })
  it('shows weekly progress for per_week habits regardless of the flag', () => {
    const weekly = { ...base, schedule: { type: 'per_week' as const, times: 3 }, weekDone: 1, streakStale: true }
    expect(progressText(weekly, true, '2026-12-11')).toBe('2/3 w tym tygodniu')
  })
})
