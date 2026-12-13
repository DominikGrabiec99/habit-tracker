import { describe, expect, it } from 'vitest'
import { ALL_DAYS_MASK } from './habits'
import { progressionWindow, suggestedTarget, valuesPeriods, weekNumber } from './habitValues'

describe('valuesPeriods', () => {
  it('30d: the last 30 days and the 30 before', () => {
    expect(valuesPeriods('30d', '2026-12-11')).toEqual({
      cur: { from: '2026-11-12', to: '2026-12-11' },
      prev: { from: '2026-10-13', to: '2026-11-11' },
    })
  })

  it('12w: Monday-aligned 12 weeks ending with the current one', () => {
    const { cur, prev } = valuesPeriods('12w', '2026-12-11')
    expect(cur).toEqual({ from: '2026-09-21', to: '2026-12-11' })
    expect(prev).toEqual({ from: '2026-06-29', to: '2026-09-20' })
  })

  it('numbers weeks from Monday 2000-01-03', () => {
    expect(weekNumber('2000-01-03')).toBe(0)
    expect(weekNumber('2000-01-09')).toBe(0)
    expect(weekNumber('2000-01-10')).toBe(1)
  })
})

describe('progressionWindow', () => {
  it('spans the 7 due days before today', () => {
    expect(progressionWindow('2026-12-11', '2026-01-01', ALL_DAYS_MASK)).toEqual({ from: '2026-12-04', to: '2026-12-10' })
    // pn, śr, pt
    expect(progressionWindow('2026-12-11', '2026-01-01', 0b0010101)).toEqual({ from: '2026-11-25', to: '2026-12-10' })
  })

  it('is null when fewer than 7 due days passed since start', () => {
    expect(progressionWindow('2026-12-11', '2026-12-05', ALL_DAYS_MASK)).toBeNull()
    expect(progressionWindow('2026-12-11', '2026-12-04', ALL_DAYS_MASK)).not.toBeNull()
  })
})

describe('suggestedTarget', () => {
  it('adds one step without float drift', () => {
    expect(suggestedTarget(2000, 250)).toBe(2250)
    expect(suggestedTarget(0.2, 0.1)).toBe(0.3)
  })
})
