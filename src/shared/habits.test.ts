import { describe, expect, it } from 'vitest'
import { addDays, dayNumber } from './date'
import { ALL_DAYS_MASK, countDueDays, daysToMask, dueOrdinal, isDueOn, maskToDays, popcount7, round3, scheduleToMask } from './habits'

describe('habit masks', () => {
  it('daysToMask / maskToDays roundtrip', () => {
    expect(daysToMask([0, 2, 4])).toBe(0b10101)
    expect(maskToDays(0b10101)).toEqual([0, 2, 4])
    expect(daysToMask([0, 1, 2, 3, 4, 5, 6])).toBe(127)
    expect(maskToDays(127)).toHaveLength(7)
  })

  it('popcount7', () => {
    expect(popcount7(0)).toBe(0)
    expect(popcount7(127)).toBe(7)
    expect(popcount7(0b1010101)).toBe(4)
  })

  it('isDueOn uses 0 = Monday', () => {
    const monWedFri = daysToMask([0, 2, 4])
    expect(isDueOn('2026-12-07', monWedFri)).toBe(true) // pn
    expect(isDueOn('2026-12-08', monWedFri)).toBe(false) // wt
    expect(isDueOn('2026-12-11', monWedFri)).toBe(true) // pt
  })

  it('dueOrdinal counts due days up to and including d', () => {
    const mask = daysToMask([0, 2, 4])
    // 2000-01-03 (pn) = 0 -> 1 due day so far
    expect(dueOrdinal(0, mask)).toBe(1)
    expect(dueOrdinal(1, mask)).toBe(1)
    expect(dueOrdinal(2, mask)).toBe(2)
    expect(dueOrdinal(6, mask)).toBe(3)
    expect(dueOrdinal(7, mask)).toBe(4)
    expect(dueOrdinal(-1, mask)).toBe(0)
  })

  it('countDueDays matches brute force over many dates and masks', () => {
    const masks = [127, 1, 0b0011111, 0b1100000, 0b1010101, 0b0100010]
    for (const mask of masks) {
      for (let i = 0; i < 50; i++) {
        const from = addDays('2026-01-01', i * 7 + (i % 5))
        const to = addDays(from, (i * 3) % 40)
        let expected = 0
        for (let d = from; d <= to; d = addDays(d, 1)) if (isDueOn(d, mask)) expected++
        expect(countDueDays(from, to, mask)).toBe(expected)
      }
    }
    expect(countDueDays('2026-12-11', '2026-12-10', 127)).toBe(0)
  })

  it('round3 avoids floating point drift', () => {
    expect(round3(0.1 + 0.2)).toBe(0.3)
    expect(dayNumber('2000-01-03')).toBe(0)
  })
})

describe('scheduleToMask', () => {
  it('maps weekdays to their mask and everything else to all days', () => {
    expect(scheduleToMask({ type: 'weekdays', days: [0, 2, 4] })).toBe(0b10101)
    expect(scheduleToMask({ type: 'daily' })).toBe(ALL_DAYS_MASK)
    expect(scheduleToMask({ type: 'per_week' })).toBe(ALL_DAYS_MASK)
    expect(ALL_DAYS_MASK).toBe(127)
  })
})
