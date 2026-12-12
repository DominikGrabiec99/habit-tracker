import { describe, expect, it } from 'vitest'
import { formatDelta, formatRangeTitle, formatStreak, plural, seriesLabels } from './format'

describe('stats format', () => {
  it('plural handles 1, 2–4, 5+, teens and 22', () => {
    const f = (n: number) => plural(n, 'zadanie', 'zadania', 'zadań')
    expect([0, 1, 2, 4, 5, 12, 14, 22, 25].map(f)).toEqual(['zadań', 'zadanie', 'zadania', 'zadania', 'zadań', 'zadań', 'zadań', 'zadania', 'zadań'])
  })
  it('formatDelta shows sign and the comparison period', () => {
    expect(formatDelta(4, 'week')).toBe('+4 pp względem poprzedniego tygodnia')
    expect(formatDelta(-12, 'month')).toBe('−12 pp względem poprzedniego miesiąca')
    expect(formatDelta(0, 'year')).toBe('Bez zmian względem poprzedniego roku')
    expect(formatDelta(null, 'week')).toBeNull()
  })
  it('formatStreak uses days or weeks', () => {
    expect(formatStreak({ habitId: 1, name: 'x', unit: 'days', length: 34 })).toBe('34 dni')
    expect(formatStreak({ habitId: 1, name: 'x', unit: 'weeks', length: 3 })).toBe('3 tygodnie')
  })
  it('formatRangeTitle', () => {
    expect(formatRangeTitle('year', '2026-01-01')).toBe('2026')
    expect(formatRangeTitle('month', '2026-12-01')).toBe('Grudzień 2026')
  })
  it('seriesLabels: week ticks are weekday names, month ticks every 5th day', () => {
    const week = Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-${String(7 + i).padStart(2, '0')}`, rate: 50 }))
    expect(seriesLabels('week', week).ticks.map((t) => t.label)).toEqual(['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'])
    const month = Array.from({ length: 31 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, rate: 50 }))
    expect(seriesLabels('month', month).ticks.map((t) => t.label)).toEqual(['1', '5', '10', '15', '20', '25', '30'])
  })
})
