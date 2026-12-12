import { describe, expect, it } from 'vitest'
import {
  averageRate,
  describeSeries,
  evenPositions,
  isBelowAverage,
  linePath,
  scaleLinear,
  shiftStatsPeriod,
  statsPeriod,
  weekdayConclusion,
} from './stats'

describe('statsPeriod', () => {
  it('week is Monday–Sunday', () => {
    expect(statsPeriod('week', '2026-12-11')).toEqual({ from: '2026-12-07', to: '2026-12-13' })
    expect(statsPeriod('week', '2026-12-07')).toEqual({ from: '2026-12-07', to: '2026-12-13' })
    expect(statsPeriod('week', '2026-12-13')).toEqual({ from: '2026-12-07', to: '2026-12-13' })
  })
  it('month and year are calendar periods', () => {
    expect(statsPeriod('month', '2024-02-10')).toEqual({ from: '2024-02-01', to: '2024-02-29' })
    expect(statsPeriod('year', '2026-06-15')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
  })
  it('shifts across month and year boundaries', () => {
    expect(shiftStatsPeriod('month', '2026-01-01', -1)).toEqual({ from: '2025-12-01', to: '2025-12-31' })
    expect(shiftStatsPeriod('week', '2026-01-05', -1)).toEqual({ from: '2025-12-29', to: '2026-01-04' })
    expect(shiftStatsPeriod('year', '2026-01-01', 1)).toEqual({ from: '2027-01-01', to: '2027-12-31' })
  })
})

describe('weekdayConclusion', () => {
  it('needs at least 3 days with data', () => {
    expect(weekdayConclusion([80, 70, null, null, null, null, null])).toBeNull()
    expect(weekdayConclusion([null, null, null, null, null, null, null])).toBeNull()
  })
  it('says the weekend is weakest when both days are clearly lower', () => {
    const c = weekdayConclusion([90, 85, 80, 90, 88, 50, 40])
    expect(c?.title).toBe('Najsłabszy jest weekend')
    expect(c?.subtitle).toContain('poniedziałek')
  })
  it('names the weakest weekday otherwise', () => {
    const c = weekdayConclusion([90, 85, 40, 90, 88, 80, 82])
    expect(c?.title).toBe('Najsłabszy dzień: środa (40%)')
  })
  it('does not call it a weekend when only one weekend day is weak', () => {
    expect(weekdayConclusion([90, 90, 90, 90, 90, 40, 90])?.title).toBe('Najsłabszy dzień: sobota (40%)')
  })
  it('reports an even week when spread is small', () => {
    expect(weekdayConclusion([80, 82, 84, 80, 83, 81, 80])?.title).toBe('Realizacja jest wyrównana przez cały tydzień')
  })
})

describe('averages and scales', () => {
  it('averageRate skips nulls', () => {
    expect(averageRate([100, null, 50])).toBe(75)
    expect(averageRate([null, null])).toBeNull()
  })
  it('flags bars below the average only', () => {
    expect(isBelowAverage(40, 70)).toBe(true)
    expect(isBelowAverage(70, 70)).toBe(false)
    expect(isBelowAverage(null, 70)).toBe(false)
    expect(isBelowAverage(10, null)).toBe(false)
  })
  it('scaleLinear maps domain to range, also inverted', () => {
    const y = scaleLinear([0, 100], [200, 0])
    expect(y(0)).toBe(200)
    expect(y(100)).toBe(0)
    expect(y(25)).toBe(150)
    expect(scaleLinear([5, 5], [10, 20])(5)).toBe(10)
  })
  it('evenPositions spreads points', () => {
    expect(evenPositions(0, 0, 10)).toEqual([])
    expect(evenPositions(1, 0, 10)).toEqual([5])
    expect(evenPositions(3, 0, 10)).toEqual([0, 5, 10])
  })
  it('linePath breaks at null values', () => {
    expect(linePath([{ x: 0, y: 10 }, { x: 5, y: 20 }, { x: 10, y: null }, { x: 15, y: 5 }])).toBe('M0 10 L5 20 M15 5')
    expect(linePath([{ x: 0, y: null }])).toBe('')
  })
  it('describeSeries lists labels with values or "brak danych"', () => {
    expect(describeSeries(['pn', 'wt'], [80, null])).toBe('pn 80%, wt brak danych')
  })
})
