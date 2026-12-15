import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, createHabit, putLog, resetDb, seedLog, seedTask, setStartDate, setupAccount, WATER_HABIT } from '../setup/helpers'

let cookie: string

interface Body {
  date: string
  habits: { items: { id: number; name: string; log: { status: string; value: number } | null; weekDone: number; progression: unknown }[] }
  tasks: { items: { id: number; title: string; date: string }[]; overdue: { id: number; title: string }[] }
}

async function day(date?: string): Promise<Body> {
  const res = await call(date ? `/api/today?date=${date}` : '/api/today', { cookie })
  expect(res.status).toBe(200)
  return (await res.json()) as Body
}

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z')) // piątek
})
afterEach(() => vi.useRealTimers())

describe('GET /api/today?date=', () => {
  it('returns 401 without a session', async () => {
    expect((await call('/api/today?date=2026-12-12')).status).toBe(401)
  })

  it('without date (or with date = today) behaves like before', async () => {
    const h = await createHabit(cookie)
    await seedTask({ title: 'Wczorajsze', date: '2026-12-10' })
    await seedTask({ title: 'Dzisiejsze', date: '2026-12-11' })
    const a = await day()
    const b = await day('2026-12-11')
    expect(b).toEqual(a)
    expect(a.date).toBe('2026-12-11')
    expect(a.habits.items.map((i) => i.id)).toEqual([h.id])
    expect(a.tasks.items.map((t) => t.title)).toEqual(['Dzisiejsze'])
    expect(a.tasks.overdue.map((t) => t.title)).toEqual(['Wczorajsze'])
  })

  it('future day: habits by schedule, tasks of that day only, no overdue', async () => {
    const daily = await createHabit(cookie, { name: 'Codziennie' })
    const monday = await createHabit(cookie, { name: 'Poniedziałki', schedule: { type: 'weekdays', days: [0] } })
    const saturday = await createHabit(cookie, { name: 'Soboty', schedule: { type: 'weekdays', days: [5] } })
    await seedTask({ title: 'Zaległe', date: '2026-12-09' })
    await seedTask({ title: 'Sobotnie', date: '2026-12-12' })
    await seedTask({ title: 'Niedzielne', date: '2026-12-13' })
    const body = await day('2026-12-12') // sobota
    expect(body.date).toBe('2026-12-12')
    const ids = body.habits.items.map((i) => i.id)
    expect(ids).toContain(daily.id)
    expect(ids).toContain(saturday.id)
    expect(ids).not.toContain(monday.id)
    expect(body.tasks.items.map((t) => t.title)).toEqual(['Sobotnie'])
    expect(body.tasks.overdue).toEqual([])
  })

  it('future day: per_week progress comes from the week containing that day', async () => {
    const h = await createHabit(cookie, { schedule: { type: 'per_week', times: 2 } })
    await setStartDate(h.id, '2026-11-01')
    await seedLog(h.id, '2026-12-07', 'done')
    await seedLog(h.id, '2026-12-08', 'done')
    expect((await day('2026-12-12')).habits.items).toHaveLength(0) // limit tygodnia osiągnięty
    const next = await day('2026-12-15') // wtorek następnego tygodnia
    expect(next.habits.items[0]).toMatchObject({ id: h.id, weekDone: 0 })
  })

  it('past day: shows its own logs and tasks, including a log on a non-due day', async () => {
    const water = await createHabit(cookie, WATER_HABIT)
    const monday = await createHabit(cookie, { name: 'Pn', schedule: { type: 'weekdays', days: [0] } })
    await setStartDate(water.id, '2026-12-01')
    await setStartDate(monday.id, '2026-12-01')
    await putLog(cookie, water.id, '2026-12-09', { value: 500 })
    await putLog(cookie, monday.id, '2026-12-09', { status: 'freeze' }) // środa, poza harmonogramem
    await seedTask({ title: 'Środowe', date: '2026-12-09' })
    const body = await day('2026-12-09')
    expect(body.habits.items.find((i) => i.id === water.id)?.log).toEqual({ status: 'partial', value: 500 })
    expect(body.habits.items.find((i) => i.id === monday.id)?.log?.status).toBe('freeze')
    expect(body.tasks.items.map((t) => t.title)).toEqual(['Środowe'])
    expect(body.tasks.overdue).toEqual([])
    expect((await day()).habits.items.find((i) => i.id === water.id)?.log).toBeNull()
  })

  it('accepts the whole -30..+30 range and rejects beyond it or malformed dates', async () => {
    expect((await day('2026-11-11')).date).toBe('2026-11-11')
    expect((await day('2027-01-10')).date).toBe('2027-01-10')
    for (const date of ['2026-11-10', '2027-01-11', '2026-02-30', 'jutro', '2026-12-1']) {
      const res = await call(`/api/today?date=${date}`, { cookie })
      expect(res.status, date).toBe(400)
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR')
    }
  })
})
