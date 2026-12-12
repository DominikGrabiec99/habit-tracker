import { describe, expect, it } from 'vitest'
import { addDays, addDaysIso, capitalizeFirst, dayNumber, diffDays, formatDayLongPl, isValidDay, startOfWeek, todayInWarsaw, warsawDayStartUtc, daysInMonth, weekdayIndex, nowTimeInWarsaw, warsawDstWindow } from './date'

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

  it('todayInWarsaw around DST switch back (2026-10-25)', () => {
    expect(todayInWarsaw(new Date('2026-10-24T21:59:00Z'))).toBe('2026-10-24')
    expect(todayInWarsaw(new Date('2026-10-24T22:00:00Z'))).toBe('2026-10-25')
    expect(todayInWarsaw(new Date('2026-10-25T22:59:00Z'))).toBe('2026-10-25')
    expect(todayInWarsaw(new Date('2026-10-25T23:00:00Z'))).toBe('2026-10-26')
  })

  it('addDays works across months, years and DST days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30')
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26')
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
  })

  it('weekdayIndex: 0 = Monday ... 6 = Sunday', () => {
    expect(weekdayIndex('2026-12-07')).toBe(0)
    expect(weekdayIndex('2026-12-11')).toBe(4)
    expect(weekdayIndex('2026-12-13')).toBe(6)
  })

  it('startOfWeek returns Monday', () => {
    expect(startOfWeek('2026-12-13')).toBe('2026-12-07')
    expect(startOfWeek('2026-12-07')).toBe('2026-12-07')
    expect(startOfWeek('2027-01-01')).toBe('2026-12-28')
  })

  it('dayNumber counts days since Monday 2000-01-03 and is stable over DST', () => {
    expect(dayNumber('2000-01-03')).toBe(0)
    expect(dayNumber('2000-01-10')).toBe(7)
    expect(dayNumber('2026-03-30') - dayNumber('2026-03-28')).toBe(2)
    expect(dayNumber('2026-10-26') - dayNumber('2026-10-24')).toBe(2)
    expect(dayNumber('2026-12-07') % 7).toBe(0)
  })

  it('diffDays and isValidDay', () => {
    expect(diffDays('2026-12-01', '2026-12-11')).toBe(10)
    expect(isValidDay('2026-02-30')).toBe(false)
    expect(isValidDay('2026-2-3')).toBe(false)
    expect(isValidDay('2024-02-29')).toBe(true)
  })

  it('capitalizeFirst', () => {
    expect(capitalizeFirst('piątek, 11 grudnia')).toBe('Piątek, 11 grudnia')
    expect(capitalizeFirst('')).toBe('')
  })

  it('warsawDayStartUtc handles winter, summer and DST switches', () => {
    expect(warsawDayStartUtc('2026-12-11')).toBe('2026-12-10T23:00:00.000Z')
    expect(warsawDayStartUtc('2026-07-11')).toBe('2026-07-10T22:00:00.000Z')
    expect(warsawDayStartUtc('2026-03-29')).toBe('2026-03-28T23:00:00.000Z')
    expect(warsawDayStartUtc('2026-03-30')).toBe('2026-03-29T22:00:00.000Z')
    expect(warsawDayStartUtc('2026-10-25')).toBe('2026-10-24T22:00:00.000Z')
    expect(warsawDayStartUtc('2026-10-26')).toBe('2026-10-25T23:00:00.000Z')
  })

  it('daysInMonth', () => {
    expect(daysInMonth(2026, 2)).toBe(28)
    expect(daysInMonth(2028, 2)).toBe(29)
    expect(daysInMonth(2026, 12)).toBe(31)
  })
})

describe('nowTimeInWarsaw', () => {
  it('returns HH:MM in Europe/Warsaw (winter and summer time)', () => {
    expect(nowTimeInWarsaw(new Date('2026-12-11T08:05:00Z'))).toBe('09:05')
    expect(nowTimeInWarsaw(new Date('2026-07-01T22:30:00Z'))).toBe('00:30')
  })
})

describe('warsawDstWindow', () => {
  it('returns last Sunday of March and October at 01:00 UTC', () => {
    expect(warsawDstWindow(2026)).toEqual({ start: '2026-03-29T01:00:00.000Z', end: '2026-10-25T01:00:00.000Z' })
    expect(warsawDstWindow(2027)).toEqual({ start: '2027-03-28T01:00:00.000Z', end: '2027-10-31T01:00:00.000Z' })
  })
})
