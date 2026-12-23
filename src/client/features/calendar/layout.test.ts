import { describe, expect, it } from 'vitest'
import { contrastRatio } from '@/client/lib/color'
import { ALL_TONES, DEFAULT_TONE, DONE_TONE, toneFor } from './colors'
import { formatRange, navLabels, weekdayAbbr } from './format'
import {
  clampStart,
  GRID_END_MIN,
  GRID_START_MIN,
  layoutBlocks,
  minutesToOffset,
  minutesToTime,
  monthGrid,
  offsetToMinutes,
  PX_PER_MIN,
  rangeFor,
  shiftDate,
  snapMinutes,
  timeToMinutes,
  weekDays,
} from './layout'

const t = (id: number, startTime: string | null, durationMin: number | null = null) => ({ id, startTime, durationMin })

describe('layoutBlocks', () => {
  it('positions from start time and duration (px per minute from 06:00)', () => {
    const [b] = layoutBlocks([t(1, '08:00', 60)])
    expect(b?.top).toBeCloseTo(120 * PX_PER_MIN)
    expect(b?.height).toBeCloseTo(60 * PX_PER_MIN)
    expect(b).toMatchObject({ column: 0, columns: 1, startMin: 480, endMin: 540 })
  })

  it('defaults to 30 minutes without a duration and skips untimed tasks', () => {
    const blocks = layoutBlocks([t(1, '10:00'), t(2, null, 30)])
    expect(blocks).toHaveLength(1)
    expect(blocks[0]?.endMin).toBe(10 * 60 + 30)
  })

  it('gives very short tasks a minimum visual height and clamps to the grid', () => {
    const [short] = layoutBlocks([t(1, '09:00', 5)])
    expect(short?.endMin).toBe(9 * 60 + 25)
    const [early] = layoutBlocks([t(2, '05:00', 120)])
    expect(early?.startMin).toBe(GRID_START_MIN)
    const [late] = layoutBlocks([t(3, '23:50', 120)])
    expect(late?.endMin).toBe(GRID_END_MIN)
    expect(late?.height).toBeGreaterThan(0)
  })

  it('splits width for overlapping blocks and reuses columns after a gap', () => {
    const blocks = layoutBlocks([t(1, '09:00', 60), t(2, '09:30', 60), t(3, '10:00', 30), t(4, '12:00', 30)])
    const byId = Object.fromEntries(blocks.map((b) => [b.task.id, b]))
    expect(byId[1]).toMatchObject({ column: 0, columns: 2 })
    expect(byId[2]).toMatchObject({ column: 1, columns: 2 })
    // 10:00 zaczyna się, gdy 1. blok już się skończył -> wraca do kolumny 0, ten sam klaster
    expect(byId[3]).toMatchObject({ column: 0, columns: 2 })
    expect(byId[4]).toMatchObject({ column: 0, columns: 1 })
  })

  it('three simultaneous blocks use three columns; touching blocks do not overlap', () => {
    const three = layoutBlocks([t(1, '09:00', 60), t(2, '09:00', 60), t(3, '09:15', 30)])
    expect(three.map((b) => b.columns)).toEqual([3, 3, 3])
    expect(new Set(three.map((b) => b.column)).size).toBe(3)
    const touching = layoutBlocks([t(1, '09:00', 30), t(2, '09:30', 30)])
    expect(touching.map((b) => b.columns)).toEqual([1, 1])
  })
})

describe('time helpers', () => {
  it('converts times and snaps', () => {
    expect(timeToMinutes('09:45')).toBe(585)
    expect(minutesToTime(585)).toBe('09:45')
    expect(snapMinutes(593, 15)).toBe(600)
    expect(snapMinutes(614, 30, 'floor')).toBe(600)
    expect(offsetToMinutes(minutesToOffset(500))).toBeCloseTo(500)
  })
  it('clampStart keeps drags inside the grid in 15-minute steps', () => {
    expect(clampStart(0)).toBe(GRID_START_MIN)
    expect(clampStart(2000)).toBe(GRID_END_MIN - 15)
    expect(clampStart(8 * 60 + 8)).toBe(8 * 60 + 15)
  })
})

describe('calendar ranges', () => {
  it('week starts on Monday', () => {
    expect(weekDays('2026-12-11')).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'])
    expect(rangeFor('week', '2026-12-13')).toEqual({ from: '2026-12-07', to: '2026-12-13' })
  })
  it('month grid is 6 x 7 from the Monday on/before the 1st', () => {
    const grid = monthGrid('2026-12-11')
    expect(grid).toHaveLength(42)
    expect(grid[0]).toEqual({ day: '2026-11-30', inMonth: false })
    expect(grid[1]).toEqual({ day: '2026-12-01', inMonth: true })
    expect(grid[41]).toEqual({ day: '2027-01-10', inMonth: false })
    // miesiąc zaczynający się w poniedziałek (2026-06-01)
    expect(monthGrid('2026-06-15')[0]).toEqual({ day: '2026-06-01', inMonth: true })
    expect(rangeFor('month', '2026-12-11')).toEqual({ from: '2026-11-30', to: '2027-01-10' })
  })
  it('shifts day, week and month (year boundaries)', () => {
    expect(shiftDate('day', '2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftDate('week', '2026-12-28', 1)).toBe('2027-01-04')
    expect(shiftDate('month', '2026-12-11', 1)).toBe('2027-01-01')
    expect(shiftDate('month', '2027-01-20', -1)).toBe('2026-12-01')
  })
})

describe('formatRange / navLabels', () => {
  it('week inside one month', () => {
    expect(formatRange('week', '2026-12-11')).toEqual({ title: '7–13 grudnia', subtitle: 'Grudzień 2026' })
  })
  it('week across months and years', () => {
    expect(formatRange('week', '2026-12-30').title).toBe('28 grudnia – 3 stycznia')
    expect(formatRange('week', '2026-12-30').subtitle).toBe('Grudzień 2026 – Styczeń 2027')
    expect(formatRange('week', '2026-11-02').subtitle).toBe('Listopad 2026')
  })
  it('day and month', () => {
    expect(formatRange('day', '2026-12-11')).toEqual({ title: 'Piątek, 11 grudnia', subtitle: 'Grudzień 2026' })
    expect(formatRange('month', '2026-12-11')).toEqual({ title: 'Grudzień 2026', subtitle: null })
  })
  it('two-letter weekday abbreviations', () => {
    expect(weekDays('2026-12-11').map(weekdayAbbr)).toEqual(['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'])
  })
  it('aria labels per view', () => {
    expect(navLabels('week')).toEqual({ prev: 'Poprzedni tydzień', next: 'Następny tydzień' })
    expect(navLabels('day').next).toBe('Następny dzień')
    expect(navLabels('month').prev).toBe('Poprzedni miesiąc')
  })
})

describe('block colours', () => {
  it('uses the first tag colour, default green, grey when done', () => {
    const tags = [{ id: 5, name: 'a', color: 'blue' }]
    expect(toneFor([5], tags, false).accent).toBe('#2C6A9A')
    expect(toneFor([], tags, false)).toBe(DEFAULT_TONE)
    expect(toneFor([99], tags, false)).toBe(DEFAULT_TONE)
    expect(toneFor([5], tags, true)).toBe(DONE_TONE)
  })
  it('text on the block background has contrast >= 4.5:1 for every tone', () => {
    for (const tone of ALL_TONES) expect(contrastRatio(tone.color, tone.background)).toBeGreaterThanOrEqual(4.5)
  })
})
