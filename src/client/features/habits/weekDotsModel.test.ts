import { describe, expect, it } from 'vitest'
import { buildWeekDots, describeWeekDots } from './weekDotsModel'

const base = { weekStart: '2026-12-07', today: '2026-12-10', startDate: '2026-12-01', schedule: { type: 'daily' } as const }

describe('buildWeekDots', () => {
  it('marks done, freeze, missed, today pending and future', () => {
    const dots = buildWeekDots({
      ...base,
      logs: [
        { date: '2026-12-07', status: 'done' },
        { date: '2026-12-08', status: 'freeze' },
      ],
    })
    expect(dots.map((d) => d.kind)).toEqual(['done', 'freeze', 'missed', 'future', 'future', 'future', 'future'])
  })

  it('treats skipped and partial as not done', () => {
    const dots = buildWeekDots({
      ...base,
      today: '2026-12-13',
      logs: [
        { date: '2026-12-07', status: 'skipped' },
        { date: '2026-12-08', status: 'partial' },
      ],
    })
    expect(dots[0]?.kind).toBe('missed')
    expect(dots[1]?.kind).toBe('missed')
  })

  it('marks non-due weekdays and days before start_date as off', () => {
    const dots = buildWeekDots({
      ...base,
      startDate: '2026-12-09',
      schedule: { type: 'weekdays', days: [0, 2, 4] },
      today: '2026-12-13',
      logs: [],
    })
    expect(dots.map((d) => d.kind)).toEqual(['off', 'off', 'missed', 'off', 'missed', 'off', 'off'])
  })

  it('per_week habits treat every day as available', () => {
    const dots = buildWeekDots({ ...base, schedule: { type: 'per_week', times: 3 }, logs: [] })
    expect(dots.map((d) => d.kind)).toEqual(['missed', 'missed', 'missed', 'future', 'future', 'future', 'future'])
  })

  it('a done log on a non-due day is still shown as done', () => {
    const dots = buildWeekDots({ ...base, schedule: { type: 'weekdays', days: [0] }, logs: [{ date: '2026-12-08', status: 'done' }] })
    expect(dots[1]?.kind).toBe('done')
  })

  it('describes the dots for assistive tech', () => {
    const dots = buildWeekDots({ ...base, logs: [{ date: '2026-12-07', status: 'done' }] })
    expect(describeWeekDots(dots)).toBe(
      'pn: zrobione, wt: niezrobione, śr: niezrobione, cz: jeszcze nie, pt: jeszcze nie, sb: jeszcze nie, nd: jeszcze nie',
    )
  })
})
