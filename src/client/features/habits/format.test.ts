import { describe, expect, it } from 'vitest'
import { formatPercent, formatQuantity, formatSchedule, formatStepLabel, formatStreak } from './format'

describe('formatSchedule', () => {
  it('formats all schedule kinds', () => {
    expect(formatSchedule({ type: 'daily' })).toBe('codziennie')
    expect(formatSchedule({ type: 'daily' }, '18:00')).toBe('codziennie, 18:00')
    expect(formatSchedule({ type: 'weekdays', days: [4, 3, 2, 1, 0] })).toBe('pon–pt')
    expect(formatSchedule({ type: 'weekdays', days: [0, 2, 4] })).toBe('pon, śr, pt')
    expect(formatSchedule({ type: 'weekdays', days: [5, 6] }, '09:30')).toBe('sob, nd, 09:30')
    expect(formatSchedule({ type: 'per_week', times: 3 })).toBe('3× w tygodniu')
  })
})

describe('formatQuantity', () => {
  it('uses a decimal comma and liters for ml targets >= 1000', () => {
    expect(formatQuantity(1500, 2000, 'ml')).toBe('1,5 / 2 l')
    expect(formatQuantity(0, 2000, 'ml')).toBe('0 / 2 l')
    expect(formatQuantity(250, 2000, 'ml')).toBe('0,25 / 2 l')
  })
  it('keeps ml for small targets and converts g to kg', () => {
    expect(formatQuantity(100, 500, 'ml')).toBe('100 / 500 ml')
    expect(formatQuantity(500, 1500, 'g')).toBe('0,5 / 1,5 kg')
  })
  it('leaves other units alone', () => {
    expect(formatQuantity(3, 8, 'szkl.')).toBe('3 / 8 szkl.')
    expect(formatQuantity(7500, 10000, 'kroków')).toBe('7500 / 10\u00a0000 kroków')
  })
})

describe('formatStepLabel / formatStreak / formatPercent', () => {
  it('formats the step in the base unit', () => {
    expect(formatStepLabel(250, 'ml')).toBe('+250 ml')
    expect(formatStepLabel(0.5, 'l')).toBe('+0,5 l')
  })
  it('inflects streaks', () => {
    expect(formatStreak(1)).toBe('1 dzień')
    expect(formatStreak(2)).toBe('2 dni')
    expect(formatStreak(12)).toBe('12 dni')
    expect(formatStreak(1, 'weeks')).toBe('1 tydz.')
    expect(formatStreak(4, 'weeks')).toBe('4 tyg.')
  })
  it('formats percentages with a dash for null', () => {
    expect(formatPercent(null)).toBe('—')
    expect(formatPercent(0.5)).toBe('50%')
    expect(formatPercent(2 / 3)).toBe('67%')
  })
})
