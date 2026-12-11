import { describe, expect, it } from 'vitest'
import { addDaysIso, formatDayLongPl, todayInWarsaw } from './date'

describe('date', () => {
  it('todayInWarsaw uses Europe/Warsaw (winter, UTC+1)', () => {
    expect(todayInWarsaw(new Date('2026-01-10T23:30:00Z'))).toBe('2026-01-11')
    expect(todayInWarsaw(new Date('2026-01-10T22:59:00Z'))).toBe('2026-01-10')
  })

  it('todayInWarsaw handles summer time (UTC+2)', () => {
    expect(todayInWarsaw(new Date('2026-07-10T22:30:00Z'))).toBe('2026-07-11')
    expect(todayInWarsaw(new Date('2026-07-10T21:59:00Z'))).toBe('2026-07-10')
  })

  it('todayInWarsaw around DST switch (2026-03-29)', () => {
    expect(todayInWarsaw(new Date('2026-03-28T22:59:00Z'))).toBe('2026-03-28')
    expect(todayInWarsaw(new Date('2026-03-28T23:00:00Z'))).toBe('2026-03-29')
  })

  it('addDaysIso adds whole days', () => {
    expect(addDaysIso('2026-01-01T00:00:00.000Z', 365)).toBe('2027-01-01T00:00:00.000Z')
  })

  it('formatDayLongPl formats Polish long date', () => {
    expect(formatDayLongPl('2026-12-11')).toBe('piątek, 11 grudnia')
  })
})
