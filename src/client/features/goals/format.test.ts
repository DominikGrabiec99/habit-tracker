import { describe, expect, it } from 'vitest'
import { formatGoalValue, formatParentEyebrow, formatPeriodTitle, formatWeekRange, goalHints, progressStep } from './format'

describe('goal formatting', () => {
  it('period titles', () => {
    expect(formatPeriodTitle('week', '2026-12-07')).toBe('Tydzień 50 · 7–13 grudnia')
    expect(formatPeriodTitle('week', '2026-12-28')).toBe('Tydzień 53 · 28 grudnia – 3 stycznia')
    expect(formatPeriodTitle('month', '2026-12-01')).toBe('Grudzień 2026')
    expect(formatPeriodTitle('day', '2026-12-11')).toBe('Piątek, 11 grudnia')
    expect(formatWeekRange('2026-11-30')).toBe('30 listopada – 6 grudnia')
  })

  it('parent eyebrow', () => {
    expect(formatParentEyebrow('month', '2026-12-01')).toBe('Cel miesiąca · grudzień')
    expect(formatParentEyebrow('week', '2026-12-07')).toBe('Cel tygodnia · 7–13 grudnia')
  })

  it('value text', () => {
    const base = { value: 3, targetValue: 5, unit: 'rozdz.', source: 'manual' as const, taskCount: { total: 0, done: 0 }, measurable: true }
    expect(formatGoalValue(base)).toBe('3 / 5 rozdz.')
    expect(formatGoalValue({ ...base, value: 1.5, targetValue: 2.5, unit: null })).toBe('1,5 / 2,5')
    expect(formatGoalValue({ ...base, targetValue: null, source: 'tasks', taskCount: { total: 4, done: 1 } })).toBe('1 z 4 zadań')
    expect(formatGoalValue({ ...base, measurable: false })).toBeNull()
  })

  it('hints', () => {
    const base = { parentTitle: null, source: 'manual' as const, habitName: null, measurable: false, childCount: 0, taskCount: { total: 0, done: 0 } }
    expect(goalHints(base)).toEqual([])
    expect(goalHints({ ...base, parentTitle: 'Zdrowie' })).toEqual(['↳ część celu: Zdrowie'])
    expect(goalHints({ ...base, source: 'habit', habitName: 'Czytanie', measurable: true })).toEqual(['↳ cel liczbowy, uzupełniany z nawyku Czytanie'])
    expect(goalHints({ ...base, childCount: 3 })).toEqual(['↳ postęp z celów podrzędnych (3)'])
  })

  it('progress step grows with the target', () => {
    expect([progressStep(null), progressStep(10), progressStep(100), progressStep(5000)]).toEqual([1, 1, 10, 100])
  })
})
