import { describe, expect, it } from 'vitest'
import { formatRecurrence, formatSubtasks, formatTaskDate } from './format'

describe('formatSubtasks', () => {
  it('uses Polish plural forms', () => {
    expect(formatSubtasks(1)).toBe('1 podzadanie')
    expect(formatSubtasks(2)).toBe('2 podzadania')
    expect(formatSubtasks(5)).toBe('5 podzadań')
    expect(formatSubtasks(12)).toBe('12 podzadań')
    expect(formatSubtasks(22)).toBe('22 podzadania')
  })
})

describe('formatTaskDate', () => {
  it('formats weekday, day and short month without dots', () => {
    expect(formatTaskDate('2026-12-19')).toBe('sob, 19 gru')
    expect(formatTaskDate('2026-12-11')).toBe('pt, 11 gru')
  })
})

describe('formatRecurrence', () => {
  it('describes each rule', () => {
    expect(formatRecurrence({ type: 'daily' })).toBe('codziennie')
    expect(formatRecurrence({ type: 'weekly', day: 4 })).toBe('co tydzień (pt)')
    expect(formatRecurrence({ type: 'weekdays', days: [4, 0, 2] })).toBe('pon, śr, pt')
    expect(formatRecurrence({ type: 'monthly', monthDay: 31 })).toBe('co miesiąc (31.)')
  })
})
