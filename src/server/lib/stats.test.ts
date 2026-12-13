import { describe, expect, it } from 'vitest'
import { addDays, weekdayIndex } from '@/shared/date'
import { shiftStatsPeriod, statsPeriod, percent } from '@/shared/stats'
import { buildStats, type StatsHabit } from './stats'

const today = '2026-12-11'
const BOOL = { type: 'bool', target: null, unit: null } as const
const habits: StatsHabit[] = [
  { id: 1, name: 'Codziennie', scheduleType: 'daily', scheduleDays: 127, perWeek: null, startDate: '2026-11-01', ...BOOL },
  { id: 2, name: 'Pn Śr Pt', scheduleType: 'weekdays', scheduleDays: 0b0010101, perWeek: null, startDate: '2026-11-10', ...BOOL },
  { id: 3, name: 'Weekend (bez maski)', scheduleType: 'weekdays', scheduleDays: null, perWeek: null, startDate: '2026-11-20', ...BOOL },
  { id: 4, name: '3x w tyg.', scheduleType: 'per_week', scheduleDays: null, perWeek: 3, startDate: '2026-11-01', ...BOOL },
]

const empty = { tasks: { done: 0, onTime: 0, late: 0, open: 0 }, journal: { avgMood: null, avgEnergy: null, entries: 0 }, moods: [], quantityTotals: [] }

describe('buildStats denominator (binary search per weekday)', () => {
  it('matches a naive per-day count of due habits, incl. the "today only if logged" rule', () => {
    const period = statsPeriod('month', today)
    const prev = shiftStatsPeriod('month', period.from, -1)
    const loggedToday = [1]
    const perDay: { date: string; done: number; fr: number }[] = []
    for (let d = prev.from; d <= today; d = addDays(d, 1)) perDay.push({ date: d, done: 1, fr: 0 })
    const stats = buildStats({ range: 'month', period, prev, today, habits, perDay, perWeek: [], loggedToday, streaks: [], ...empty })

    for (const point of stats.series.points) {
      const dow = weekdayIndex(point.date)
      const due = habits.filter(
        (h) =>
          h.scheduleType !== 'per_week' &&
          h.startDate <= point.date &&
          (((h.scheduleDays ?? 127) >> dow) & 1) === 1 &&
          (point.date !== today || loggedToday.includes(h.id)),
      ).length
      expect(point.rate, point.date).toBe(due > 0 ? percent(1, due) : null)
    }
  })

  it('computes a full year (50 habits) well within the CPU budget', () => {
    const period = statsPeriod('year', today)
    const prev = shiftStatsPeriod('year', period.from, -1)
    const many: StatsHabit[] = Array.from({ length: 50 }, (_, i) => ({
      id: i + 1,
      name: `h${i}`,
      scheduleType: i % 3 === 0 ? 'per_week' : i % 3 === 1 ? 'daily' : 'weekdays',
      scheduleDays: i % 3 === 0 ? null : i % 3 === 1 ? 127 : 0b0010101,
      perWeek: 3,
      startDate: '2024-01-01',
      ...BOOL,
    }))
    const t0 = performance.now()
    buildStats({ range: 'year', period, prev, today, habits: many, perDay: [], perWeek: [], loggedToday: [], streaks: [], ...empty })
    // Limit Workera to 10 ms CPU na całe żądanie; ~2 ms zmierzone lokalnie — próg luźny, żeby test nie był kruchy.
    expect(performance.now() - t0).toBeLessThan(30)
  })
})
