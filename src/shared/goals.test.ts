import { describe, expect, it } from 'vitest'
import { isoWeekNumber, isPeriodStart, parentStartFor, periodEnd, periodStartFor, shiftPeriod } from './goals'

describe('period helpers', () => {
  it('periodStartFor', () => {
    expect(periodStartFor('month', '2026-12-31')).toBe('2026-12-01')
    expect(periodStartFor('week', '2026-12-13')).toBe('2026-12-07')
    expect(periodStartFor('week', '2026-12-07')).toBe('2026-12-07')
    expect(periodStartFor('day', '2026-12-13')).toBe('2026-12-13')
  })

  it('periodEnd handles month lengths and leap years', () => {
    expect(periodEnd('month', '2026-12-01')).toBe('2026-12-31')
    expect(periodEnd('month', '2026-11-01')).toBe('2026-11-30')
    expect(periodEnd('month', '2028-02-01')).toBe('2028-02-29')
    expect(periodEnd('month', '2027-02-01')).toBe('2027-02-28')
    expect(periodEnd('week', '2026-12-28')).toBe('2027-01-03')
    expect(periodEnd('day', '2026-12-11')).toBe('2026-12-11')
  })

  it('shiftPeriod moves across year boundaries', () => {
    expect(shiftPeriod('month', '2026-12-01', 1)).toBe('2027-01-01')
    expect(shiftPeriod('month', '2026-01-01', -1)).toBe('2025-12-01')
    expect(shiftPeriod('month', '2026-12-01', -12)).toBe('2025-12-01')
    expect(shiftPeriod('week', '2026-12-28', 1)).toBe('2027-01-04')
    expect(shiftPeriod('day', '2026-12-31', 1)).toBe('2027-01-01')
  })

  it('isPeriodStart', () => {
    expect(isPeriodStart('month', '2026-12-01')).toBe(true)
    expect(isPeriodStart('month', '2026-12-02')).toBe(false)
    expect(isPeriodStart('week', '2026-12-07')).toBe(true)
    expect(isPeriodStart('week', '2026-12-08')).toBe(false)
    expect(isPeriodStart('day', '2026-02-30')).toBe(false)
  })

  it('parentStartFor: a week belongs to the month of its Monday', () => {
    expect(parentStartFor('month', '2026-12-01')).toBeNull()
    expect(parentStartFor('week', '2026-11-30')).toBe('2026-11-01')
    expect(parentStartFor('week', '2026-12-07')).toBe('2026-12-01')
    expect(parentStartFor('day', '2026-12-13')).toBe('2026-12-07')
  })

  it('isoWeekNumber matches ISO 8601', () => {
    expect(isoWeekNumber('2026-12-07')).toBe(50)
    expect(isoWeekNumber('2026-12-13')).toBe(50)
    expect(isoWeekNumber('2026-01-01')).toBe(1)
    expect(isoWeekNumber('2025-12-29')).toBe(1)
    expect(isoWeekNumber('2027-01-01')).toBe(53) // 2026 ma 53 tygodnie ISO
    expect(isoWeekNumber('2027-01-04')).toBe(1)
    expect(isoWeekNumber('2024-12-30')).toBe(1)
  })
})
