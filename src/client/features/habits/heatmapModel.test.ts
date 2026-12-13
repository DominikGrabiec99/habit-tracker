import { describe, expect, it } from 'vitest'
import { buildHeatmap } from './heatmapModel'

const input = { from: '2026-09-21', today: '2026-12-11', startDate: '2026-01-01', schedule: { type: 'daily' } as const }

describe('buildHeatmap', () => {
  it('builds 84 cells column-major starting on Monday, future cells after today', () => {
    const { cells } = buildHeatmap({ ...input, logs: [] })
    expect(cells).toHaveLength(84)
    expect(cells[0]?.date).toBe('2026-09-21')
    expect(cells[83]?.date).toBe('2026-12-13')
    expect(cells.filter((c) => c.kind === 'future').map((c) => c.date)).toEqual(['2026-12-12', '2026-12-13'])
  })

  it('maps statuses to three shades and puts the rest in labels', () => {
    const { cells, done } = buildHeatmap({
      ...input,
      logs: [
        { date: '2026-12-08', status: 'done', value: 1 },
        { date: '2026-12-09', status: 'partial', value: 500 },
        { date: '2026-12-10', status: 'freeze', value: 0 },
        { date: '2026-12-07', status: 'skipped', value: 0 },
      ],
    })
    const byDate = new Map(cells.map((c) => [c.date, c]))
    expect(byDate.get('2026-12-08')?.kind).toBe('full')
    expect(byDate.get('2026-12-09')?.kind).toBe('partial')
    expect(byDate.get('2026-12-10')?.kind).toBe('empty')
    expect(byDate.get('2026-12-10')?.label).toContain('dzień wolny')
    expect(byDate.get('2026-12-07')?.label).toContain('pominięte')
    expect(done).toBe(1)
  })

  it('summarizes done out of due days, clipped to start_date', () => {
    const h = buildHeatmap({ ...input, startDate: '2026-12-04', logs: [{ date: '2026-12-05', status: 'done', value: 1 }] })
    expect(h.due).toBe(8) // 4..11 grudnia
    expect(h.summary).toBe('Ostatnie 12 tygodni: zrobione 1 z 8 dni należnych')
  })

  it('counts only due weekdays; per_week has no due count', () => {
    const wd = buildHeatmap({
      ...input,
      startDate: '2026-12-07',
      schedule: { type: 'weekdays', days: [0, 1] },
      logs: [{ date: '2026-12-07', status: 'done', value: 1 }, { date: '2026-12-09', status: 'done', value: 1 }],
    })
    expect(wd.due).toBe(2)
    expect(wd.done).toBe(1)
    const pw = buildHeatmap({ ...input, schedule: { type: 'per_week', times: 3 }, logs: [{ date: '2026-12-07', status: 'done', value: 1 }] })
    expect(pw.due).toBeNull()
    expect(pw.summary).toBe('Ostatnie 12 tygodni: zrobione 1 dni')
  })
})
