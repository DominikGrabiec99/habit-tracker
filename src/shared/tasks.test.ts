import { describe, expect, it } from 'vitest'
import { nextOccurrence } from './tasks'

describe('nextOccurrence', () => {
  it('daily is the next day', () => {
    expect(nextOccurrence({ type: 'daily' }, '2026-12-11')).toBe('2026-12-12')
    expect(nextOccurrence({ type: 'daily' }, '2026-12-31')).toBe('2027-01-01')
  })

  it('weekly is strictly after, even on the same weekday', () => {
    // 2026-12-11 = piątek (4)
    expect(nextOccurrence({ type: 'weekly', day: 4 }, '2026-12-11')).toBe('2026-12-18')
    expect(nextOccurrence({ type: 'weekly', day: 0 }, '2026-12-11')).toBe('2026-12-14')
    expect(nextOccurrence({ type: 'weekly', day: 5 }, '2026-12-11')).toBe('2026-12-12')
  })

  it('weekdays picks the next selected day', () => {
    const rule = { type: 'weekdays', days: [0, 2, 4] } as const
    expect(nextOccurrence(rule, '2026-12-11')).toBe('2026-12-14')
    expect(nextOccurrence(rule, '2026-12-14')).toBe('2026-12-16')
    expect(nextOccurrence(rule, '2026-12-16')).toBe('2026-12-18')
  })

  it('monthly clamps to month end without drift', () => {
    const rule = { type: 'monthly', monthDay: 31 } as const
    expect(nextOccurrence(rule, '2026-01-31')).toBe('2026-02-28')
    expect(nextOccurrence(rule, '2026-02-28')).toBe('2026-03-31')
    expect(nextOccurrence(rule, '2026-03-31')).toBe('2026-04-30')
    expect(nextOccurrence({ type: 'monthly', monthDay: 29 }, '2028-01-29')).toBe('2028-02-29')
    expect(nextOccurrence({ type: 'monthly', monthDay: 29 }, '2026-01-29')).toBe('2026-02-28')
  })

  it('monthly before the day in the same month stays in that month; crosses year', () => {
    expect(nextOccurrence({ type: 'monthly', monthDay: 15 }, '2026-12-11')).toBe('2026-12-15')
    expect(nextOccurrence({ type: 'monthly', monthDay: 15 }, '2026-12-15')).toBe('2027-01-15')
  })
})
