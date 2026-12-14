import { describe, expect, it } from 'vitest'
import { formatDelta, formatPercent, formatQuantity, formatSchedule, formatStepLabel, formatUnit, formatStreak, niceMax } from './format'

describe('formatSchedule', () => {
  it('formats all schedule kinds', () => {
    expect(formatSchedule({ type: 'daily' })).toBe('codziennie')
    expect(formatSchedule({ type: 'daily' }, '18:00')).toBe('codziennie, 18:00')
    expect(formatSchedule({ type: 'weekdays', days: [4, 3, 2, 1, 0] })).toBe('pn–pt')
    expect(formatSchedule({ type: 'weekdays', days: [0, 2, 4] })).toBe('pn, śr, pt')
    expect(formatSchedule({ type: 'weekdays', days: [5, 6] }, '09:30')).toBe('sb, nd, 09:30')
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

describe('formatDelta / niceMax', () => {
  it('formats the change against the previous period', () => {
    expect(formatDelta(180, 'ml', 'poprzednie 30 dni')).toBe('+180 ml dziennie vs poprzednie 30 dni')
    expect(formatDelta(-12.34, 'g', 'poprzednie 12 tygodni')).toBe('−12,3 g dziennie vs poprzednie 12 tygodni')
    expect(formatDelta(0, 'ml', 'poprzednie 30 dni')).toBe('Bez zmiany średniej dziennej vs poprzednie 30 dni')
    expect(formatDelta(null, 'ml', 'x')).toBeNull()
  })

  it('rounds the chart axis up to a nice number', () => {
    expect([0, 3, 140, 2000, 2250, 7].map(niceMax)).toEqual([1, 5, 200, 2000, 2500, 10])
  })
})

describe('formatUnit / porcje', () => {
  it('inflects inflectable units by count, whatever form was typed', () => {
    expect(formatUnit(1, 'porcji')).toBe('porcja')
    expect(formatUnit(2, 'porcji')).toBe('porcje')
    expect(formatUnit(5, 'porcja')).toBe('porcji')
    expect(formatUnit(22, 'porcje')).toBe('porcje')
    expect(formatUnit(12, 'porcje')).toBe('porcji')
    expect(formatUnit(1, 'Szklanek')).toBe('szklanka')
    expect(formatUnit(3, 'szklanka')).toBe('szklanki')
    expect(formatUnit(5, 'strony')).toBe('stron')
  })
  it('leaves ml/g/km and unknown units alone', () => {
    expect(formatUnit(1, 'ml')).toBe('ml')
    expect(formatUnit(2, 'g')).toBe('g')
    expect(formatUnit(1, 'km')).toBe('km')
    expect(formatUnit(1, 'kroków')).toBe('kroków')
  })
  it('formats step labels and quantities', () => {
    expect(formatStepLabel(1, 'porcji')).toBe('+1 porcja')
    expect(formatStepLabel(2, 'porcji')).toBe('+2 porcje')
    expect(formatStepLabel(5, 'porcji')).toBe('+5 porcji')
    expect(formatStepLabel(250, 'ml')).toBe('+250 ml')
    expect(formatQuantity(5, 5, 'porcji')).toBe('5 / 5 porcji')
    expect(formatQuantity(1, 2, 'porcji')).toBe('1 / 2 porcje')
  })
})
