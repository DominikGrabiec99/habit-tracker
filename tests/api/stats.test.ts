import { env } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StatsResponse } from '@/shared/schemas/stats'
import { call, createHabit, resetDb, seedLog, seedTask, setStartDate, setupAccount } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z')) // piątek, tydzień 7–13 grudnia
})
afterEach(() => vi.useRealTimers())

async function stats(query: string): Promise<StatsResponse> {
  const res = await call(`/api/stats?${query}`, { cookie })
  expect(res.status).toBe(200)
  return (await res.json()) as StatsResponse
}

async function habit(overrides: Record<string, unknown> = {}, start = '2026-01-01') {
  const h = await createHabit(cookie, overrides)
  await setStartDate(h.id, start)
  return h
}

async function seedMood(date: string, mood: number | null, energy: number | null = null) {
  await env.DB.prepare('INSERT INTO journal (date, note, mood, energy, updated_at) VALUES (?, NULL, ?, ?, ?)')
    .bind(date, mood, energy, '2026-01-01T00:00:00.000Z')
    .run()
}

describe('GET /api/stats — dostęp i walidacja', () => {
  it('requires a session', async () => {
    expect((await call('/api/stats?range=week')).status).toBe(401)
  })

  it('rejects an unknown range and an invalid date', async () => {
    const bad = await call('/api/stats?range=decade', { cookie })
    expect(bad.status).toBe(400)
    expect(((await bad.json()) as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR')
    expect((await call('/api/stats?range=week&date=2026-02-30', { cookie })).status).toBe(400)
  })

  it('defaults to the current week', async () => {
    const body = await stats('')
    expect(body).toMatchObject({ range: 'week', from: '2026-12-07', to: '2026-12-13', prevFrom: '2026-11-30', prevTo: '2026-12-06' })
  })
})

describe('GET /api/stats — brak danych', () => {
  it('returns nulls and hasData=false for every range', async () => {
    for (const range of ['week', 'month', 'year']) {
      const body = await stats(`range=${range}`)
      expect(body.hasData).toBe(false)
      expect(body.habits).toEqual({ rate: null, prevRate: null, delta: null })
      expect(body.weekdays).toEqual([null, null, null, null, null, null, null])
      expect(body.tasks).toEqual({ done: 0, onTime: 0, late: 0, open: 0 })
      expect(body.streaks).toEqual([])
      expect(body.mood).toMatchObject({ avgMood: null, avgEnergy: null, entries: 0 })
      expect(body.series.points.every((p) => p.rate === null)).toBe(true)
    }
  })
})

describe('GET /api/stats — realizacja nawyków', () => {
  it('counts due days up to yesterday when today has no entry, with weekday breakdown and daily series', async () => {
    const h = await habit({}, '2026-12-07')
    await seedLog(h.id, '2026-12-07', 'done')
    await seedLog(h.id, '2026-12-08', 'done')
    await seedLog(h.id, '2026-12-09', 'skipped')
    await seedLog(h.id, '2026-12-10', 'done')
    const body = await stats('range=week')
    expect(body.habits.rate).toBe(75) // 3 z 4 dni (dziś bez wpisu poza mianownikiem)
    expect(body.weekdays).toEqual([100, 100, 0, 100, null, null, null])
    expect(body.series.unit).toBe('day')
    expect(body.series.points.map((p) => p.date)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'])
    expect(body.series.points.map((p) => p.rate)).toEqual([100, 100, 0, 100, null])
    expect(body.hasData).toBe(true)
  })

  it('counts today when it has an entry', async () => {
    const h = await habit({}, '2026-12-07')
    await seedLog(h.id, '2026-12-10', 'done')
    await seedLog(h.id, '2026-12-11', 'done')
    // 07,08,09 brak wpisu = 0; 10 i 11 zrobione => 2 z 5
    expect((await stats('range=week')).habits.rate).toBe(40)
  })

  it('keeps freeze days out of the denominator', async () => {
    const h = await habit({}, '2026-12-07')
    await seedLog(h.id, '2026-12-07', 'done')
    await seedLog(h.id, '2026-12-08', 'freeze')
    await seedLog(h.id, '2026-12-09', 'done')
    await seedLog(h.id, '2026-12-10', 'done')
    const body = await stats('range=week')
    expect(body.habits.rate).toBe(100) // 3 z 3
    expect(body.series.points[1]?.rate).toBeNull() // dzień „wolny” — mianownik 0
  })

  it('ignores days before start_date and archived habits', async () => {
    const h = await habit({}, '2026-12-09')
    await seedLog(h.id, '2026-12-09', 'done')
    await seedLog(h.id, '2026-12-10', 'done')
    await seedLog(h.id, '2026-12-08', 'done') // przed start_date — nie może dać >100%
    const archived = await habit({ name: 'Stary' }, '2026-12-01')
    await seedLog(archived.id, '2026-12-08', 'done')
    await call(`/api/habits/${archived.id}/archive`, { method: 'POST', cookie })
    const body = await stats('range=week')
    expect(body.habits.rate).toBe(100) // dni 09 i 10
    expect(body.weekdays).toEqual([null, null, 100, 100, null, null, null])
  })

  it('respects weekdays schedule (non-due days are neither counted nor required)', async () => {
    const h = await habit({ name: 'Siłownia', schedule: { type: 'weekdays', days: [0, 2] } }, '2026-11-01') // pn, śr
    await seedLog(h.id, '2026-12-07', 'done')
    await seedLog(h.id, '2026-12-08', 'done') // wtorek — nienależny, ignorowany
    // środa 09 brak wpisu
    const body = await stats('range=week')
    expect(body.habits.rate).toBe(50)
    expect(body.weekdays).toEqual([100, null, 0, null, null, null, null])
  })

  it('handles per_week habits: ended weeks need the target, the week in progress only credits', async () => {
    const h = await habit({ name: 'Bieg', schedule: { type: 'per_week', times: 2 } }, '2026-11-01')
    await seedLog(h.id, '2026-12-01', 'done') // poprzedni tydzień: 1 z 2
    await seedLog(h.id, '2026-12-08', 'done')
    await seedLog(h.id, '2026-12-09', 'done')
    const body = await stats('range=week')
    expect(body.habits.rate).toBe(100) // bieżący tydzień w toku: 2/2
    expect(body.habits.prevRate).toBe(50)
    expect(body.habits.delta).toBe(50)
    expect(body.weekdays).toEqual([null, null, null, null, null, null, null]) // per_week nie ma dnia
  })

  it('computes the delta against the previous period', async () => {
    const h = await habit({}, '2026-11-01')
    for (const d of ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']) await seedLog(h.id, d, 'done')
    await seedLog(h.id, '2026-12-07', 'done')
    await seedLog(h.id, '2026-12-08', 'done')
    await seedLog(h.id, '2026-12-10', 'done')
    const body = await stats('range=week')
    expect(body.habits).toEqual({ rate: 75, prevRate: 100, delta: -25 })
    expect(body.prevFrom).toBe('2026-11-30')
  })

  it('does not leak logs across the week boundary (Sunday vs Monday)', async () => {
    const h = await habit({}, '2026-11-01')
    await seedLog(h.id, '2026-12-06', 'done') // niedziela poprzedniego tygodnia
    await seedLog(h.id, '2026-12-07', 'done')
    const current = await stats('range=week&date=2026-12-07')
    expect(current.series.points[0]).toEqual({ date: '2026-12-07', rate: 100 })
    const previous = await stats('range=week&date=2026-12-06')
    expect(previous.from).toBe('2026-11-30')
    expect(previous.series.points).toHaveLength(7)
    expect(previous.series.points[6]).toEqual({ date: '2026-12-06', rate: 100 })
    expect(previous.weekdays[6]).toBe(100)
  })
})

describe('GET /api/stats — zakresy', () => {
  it('month: calendar bounds, daily series up to today', async () => {
    const h = await habit({}, '2026-11-01')
    await seedLog(h.id, '2026-11-30', 'done')
    await seedLog(h.id, '2026-12-01', 'done')
    const body = await stats('range=month&date=2026-12-20')
    expect(body).toMatchObject({ from: '2026-12-01', to: '2026-12-31', prevFrom: '2026-11-01', prevTo: '2026-11-30' })
    expect(body.series.unit).toBe('day')
    expect(body.series.points).toHaveLength(11) // 1–11 grudnia (okres w toku)
    expect(body.series.points[0]).toEqual({ date: '2026-12-01', rate: 100 })
    expect(body.habits.prevRate).toBe(Math.round((1 / 30) * 100))
  })

  it('month: a finished month has every day in the series', async () => {
    const h = await habit({}, '2026-01-01')
    await seedLog(h.id, '2026-11-15', 'done')
    const body = await stats('range=month&date=2026-11-10')
    expect(body.series.points).toHaveLength(30)
    expect(body.habits.rate).toBe(Math.round((1 / 30) * 100))
  })

  it('month: leap February has 29 days', async () => {
    const body = await stats('range=month&date=2024-02-10')
    expect(body).toMatchObject({ from: '2024-02-01', to: '2024-02-29', prevFrom: '2024-01-01' })
    expect(body.series.points).toHaveLength(29)
  })

  it('year: weekly series keyed by Monday, bounded to the calendar year', async () => {
    const h = await habit({}, '2026-01-01')
    await seedLog(h.id, '2026-12-07', 'done')
    await seedLog(h.id, '2025-12-31', 'done')
    const body = await stats('range=year&date=2026-06-01')
    expect(body).toMatchObject({ from: '2026-01-01', to: '2026-12-31', prevFrom: '2025-01-01', prevTo: '2025-12-31' })
    expect(body.series.unit).toBe('week')
    expect(body.series.points[0]?.date).toBe('2025-12-29') // tydzień z 1 stycznia zaczyna się w poniedziałek 29.12
    expect(body.series.points.at(-1)?.date).toBe('2026-12-07')
    expect(body.habits.rate).toBe(Math.round((1 / 345) * 100)) // 1 stycznia–11 grudnia = 345 dni
  })

  it('year: a past year without data has every week bucket with null rates', async () => {
    const body = await stats('range=year&date=2025-06-01')
    expect(body.series.points).toHaveLength(53)
    expect(body.series.points.every((p) => p.rate === null)).toBe(true)
  })

  it('a future period is empty, not an error', async () => {
    const body = await stats('range=month&date=2027-05-10')
    expect(body.series.points).toEqual([])
    expect(body.hasData).toBe(false)
  })
})

describe('GET /api/stats — zadania', () => {
  it('counts main tasks done in the period, on time vs late, ignoring subtasks and other periods', async () => {
    const parent = await seedTask({ title: 'A', status: 'done', date: '2026-12-09', completedAt: '2026-12-09T12:00:00.000Z' })
    await seedTask({ title: 'sub', status: 'done', parentId: parent, completedAt: '2026-12-09T12:00:00.000Z' })
    await seedTask({ title: 'B', status: 'done', date: '2026-12-08', completedAt: '2026-12-10T08:00:00.000Z' }) // po terminie
    await seedTask({ title: 'C', status: 'done', date: null, completedAt: '2026-12-10T08:00:00.000Z' }) // bez terminu
    await seedTask({ title: 'D', status: 'done', date: '2026-12-01', completedAt: '2026-12-06T08:00:00.000Z' }) // poprzedni tydzień
    await seedTask({ title: 'E', status: 'todo', date: '2026-12-09' })
    expect((await stats('range=week')).tasks).toEqual({ done: 3, onTime: 1, late: 1, open: 1 })
  })

  it('uses Warsaw days at the week boundary (winter, UTC+1)', async () => {
    // 2026-12-06T23:30Z = pon 00:30 w Warszawie → bieżący tydzień; 2026-12-06T22:30Z = nd 23:30 → poprzedni
    await seedTask({ title: 'in', status: 'done', completedAt: '2026-12-06T23:30:00.000Z' })
    await seedTask({ title: 'out', status: 'done', completedAt: '2026-12-06T22:30:00.000Z' })
    expect((await stats('range=week')).tasks.done).toBe(1)
    expect((await stats('range=week&date=2026-12-01')).tasks.done).toBe(1)
  })

  it('handles the DST end (25 Oct 2026) for month bounds and on-time detection', async () => {
    // październik: 30.09 22:30Z = 1.10 00:30 CEST (w październiku); po zmianie czasu (25.10) obowiązuje +1
    await seedTask({ title: 'first', status: 'done', date: '2026-10-01', completedAt: '2026-09-30T22:30:00.000Z' })
    await seedTask({ title: 'last-in', status: 'done', date: '2026-10-31', completedAt: '2026-10-31T22:30:00.000Z' }) // 23:30 CET, na czas
    await seedTask({ title: 'last-out', status: 'done', date: '2026-10-31', completedAt: '2026-10-31T23:30:00.000Z' }) // 1.11 00:30 → listopad
    // zmiana czasu: 2026-10-24T22:30Z = 25.10 00:30 CEST → po terminie (termin 24.10); 21:30Z = 23:30 CEST 24.10 → na czas
    await seedTask({ title: 'late', status: 'done', date: '2026-10-24', completedAt: '2026-10-24T22:30:00.000Z' })
    await seedTask({ title: 'ontime', status: 'done', date: '2026-10-24', completedAt: '2026-10-24T21:30:00.000Z' })
    const october = await stats('range=month&date=2026-10-15')
    expect(october.tasks).toEqual({ done: 4, onTime: 3, late: 1, open: 0 })
    expect((await stats('range=month&date=2026-11-15')).tasks.done).toBe(1)
  })

  it('handles the DST start (29 Mar 2026)', async () => {
    // przed 01:00Z obowiązuje +1: 28.03 23:30Z = 29.03 00:30 → termin 28.03 minął (po terminie)
    await seedTask({ title: 'late', status: 'done', date: '2026-03-28', completedAt: '2026-03-28T23:30:00.000Z' })
    // po zmianie +2: 29.03 01:30Z = 03:30 CEST, ten sam dzień → na czas
    await seedTask({ title: 'ontime', status: 'done', date: '2026-03-29', completedAt: '2026-03-29T01:30:00.000Z' })
    const body = await stats('range=week&date=2026-03-30') // pn 30.03 — to inny tydzień
    expect(body.tasks.done).toBe(0)
    const week = await stats('range=week&date=2026-03-29') // tydzień 23–29.03
    expect(week.tasks).toEqual({ done: 2, onTime: 1, late: 1, open: 0 })
  })
})

describe('GET /api/stats — streaks, nastrój', () => {
  it('returns the top 3 longest streaks with their names', async () => {
    const lengths: [string, number][] = [['Jeden', 1], ['Pięć', 5], ['Trzy', 3], ['Cztery', 4]]
    for (const [name, len] of lengths) {
      const h = await habit({ name }, '2026-11-01')
      for (let i = 0; i < len; i++) await seedLog(h.id, `2026-11-${String(10 + i).padStart(2, '0')}`, 'done')
    }
    const week = await habit({ name: 'Tygodniowy', schedule: { type: 'per_week', times: 1 } }, '2026-10-01')
    await seedLog(week.id, '2026-11-02', 'done')
    await seedLog(week.id, '2026-11-09', 'done')
    const body = await stats('range=month')
    expect(body.streaks.map((s) => [s.name, s.length, s.unit])).toEqual([
      ['Tygodniowy', 2, 'weeks'], // 2 tygodnie = 14 dni
      ['Pięć', 5, 'days'],
      ['Cztery', 4, 'days'],
    ])
  })

  it('averages mood and energy and relates mood to completion', async () => {
    const h = await habit({}, '2026-12-07')
    await seedLog(h.id, '2026-12-07', 'done')
    await seedLog(h.id, '2026-12-08', 'done')
    await seedLog(h.id, '2026-12-10', 'done')
    await seedMood('2026-12-07', 5, 4)
    await seedMood('2026-12-08', 4, 2)
    await seedMood('2026-12-09', 2, null) // brak wpisu nawyku → 0%
    await seedMood('2026-12-10', 5, null)
    await seedMood('2026-11-30', 1, 1) // poza tygodniem
    const body = await stats('range=week')
    expect(body.mood.entries).toBe(4)
    expect(body.mood.avgMood).toBe(4)
    expect(body.mood.avgEnergy).toBe(3)
    expect(body.mood.byMood).toEqual([
      { mood: 1, days: 0, avgRate: null },
      { mood: 2, days: 1, avgRate: 0 },
      { mood: 3, days: 0, avgRate: null },
      { mood: 4, days: 1, avgRate: 100 },
      { mood: 5, days: 2, avgRate: 100 },
    ])
  })
})
