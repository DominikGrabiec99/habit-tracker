import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, createHabit, putLog, resetDb, seedLog, setStartDate, setupAccount, WATER_HABIT } from '../setup/helpers'

let cookie: string

interface TodayItem {
  id: number
  name: string
  log: { status: string; value: number } | null
  streakBefore: number
  weekDone: number
}
interface TodayBody {
  date: string
  habits: { items: TodayItem[] }
}

async function today(): Promise<TodayBody> {
  const res = await call('/api/today', { cookie })
  expect(res.status).toBe(200)
  return (await res.json()) as TodayBody
}

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z')) // piątek
})
afterEach(() => vi.useRealTimers())

describe('GET /api/today', () => {
  it('returns 401 without a session', async () => {
    expect((await call('/api/today')).status).toBe(401)
  })

  it('returns the date and an empty list without habits', async () => {
    expect(await today()).toEqual({ date: '2026-12-11', habits: { items: [] } })
  })

  it('lists due habits sorted by sort with today log and streak before today', async () => {
    const a = await createHabit(cookie, { name: 'A' })
    const b = await createHabit(cookie, { ...WATER_HABIT, name: 'B' })
    await setStartDate(a.id, '2026-12-01')
    await seedLog(a.id, '2026-12-09', 'done')
    await seedLog(a.id, '2026-12-10', 'done')
    await putLog(cookie, a.id, '2026-12-11', { status: 'done' })
    await putLog(cookie, b.id, '2026-12-11', { value: 500 })
    const { habits } = await today()
    expect(habits.items.map((i) => i.name)).toEqual(['A', 'B'])
    expect(habits.items[0]).toMatchObject({ log: { status: 'done', value: 1 }, streakBefore: 2, weekDone: 0 })
    expect(habits.items[1]).toMatchObject({ type: 'quantity', log: { status: 'partial', value: 500 }, streakBefore: 0 })
  })

  it('streakBefore does not include today and survives a not-yet-done today', async () => {
    const h = await createHabit(cookie)
    await setStartDate(h.id, '2026-12-01')
    await seedLog(h.id, '2026-12-09', 'done')
    await seedLog(h.id, '2026-12-10', 'done')
    expect((await today()).habits.items[0]).toMatchObject({ log: null, streakBefore: 2 })
  })

  it('weekdays: shown only on due days (or when it already has an entry)', async () => {
    const h = await createHabit(cookie, { schedule: { type: 'weekdays', days: [0, 2] } }) // pn, śr
    expect((await today()).habits.items).toHaveLength(0) // piątek
    vi.setSystemTime(new Date('2026-12-09T10:00:00Z')) // środa
    expect((await today()).habits.items.map((i) => i.id)).toEqual([h.id])
  })

  it('weekdays: a log on a non-due day keeps the habit visible', async () => {
    const h = await createHabit(cookie, { schedule: { type: 'weekdays', days: [0] } })
    await putLog(cookie, h.id, '2026-12-11', { status: 'freeze' })
    expect((await today()).habits.items[0]).toMatchObject({ id: h.id, log: { status: 'freeze' } })
  })

  it('per_week: disappears after reaching the weekly limit unless it has a today entry', async () => {
    const h = await createHabit(cookie, { schedule: { type: 'per_week', times: 2 } })
    await setStartDate(h.id, '2026-12-01')
    await seedLog(h.id, '2026-12-07', 'done')
    expect((await today()).habits.items[0]).toMatchObject({ id: h.id, weekDone: 1, streakBefore: 0 })
    await seedLog(h.id, '2026-12-08', 'done')
    expect((await today()).habits.items).toHaveLength(0)
    await putLog(cookie, h.id, '2026-12-11', { status: 'done' })
    expect((await today()).habits.items[0]).toMatchObject({ id: h.id, weekDone: 2, log: { status: 'done' } })
  })

  it('skips archived habits', async () => {
    const h = await createHabit(cookie)
    await call(`/api/habits/${h.id}/archive`, { method: 'POST', cookie })
    expect((await today()).habits.items).toHaveLength(0)
  })

  it('uses the Warsaw day: 23:30 UTC in winter is the next day', async () => {
    await createHabit(cookie)
    vi.setSystemTime(new Date('2026-12-11T23:30:00Z'))
    expect((await today()).date).toBe('2026-12-12')
  })

  it('uses the Warsaw day in summer: 22:30 UTC is the next day', async () => {
    vi.setSystemTime(new Date('2026-07-10T22:30:00Z'))
    expect((await today()).date).toBe('2026-07-11')
  })
})

describe('GET /api/habits list items', () => {
  it('includes week logs, week done count and current streak', async () => {
    const h = await createHabit(cookie)
    await setStartDate(h.id, '2026-12-01')
    await seedLog(h.id, '2026-12-06', 'done') // poprzedni tydzień
    await seedLog(h.id, '2026-12-09', 'done')
    await seedLog(h.id, '2026-12-10', 'done')
    await seedLog(h.id, '2026-12-11', 'freeze')
    const list = (await (await call('/api/habits', { cookie })).json()) as {
      active: { weekLogs: { date: string }[]; weekDone: number; currentStreak: number }[]
    }
    expect(list.active[0]?.weekLogs.map((l) => l.date)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11'])
    expect(list.active[0]).toMatchObject({ weekDone: 2, currentStreak: 2 })
  })

  it('per_week habits report weekDone and no day streak', async () => {
    const h = await createHabit(cookie, { schedule: { type: 'per_week', times: 3 } })
    await seedLog(h.id, '2026-12-08', 'done')
    await seedLog(h.id, '2026-12-10', 'done')
    const list = (await (await call('/api/habits', { cookie })).json()) as { active: { weekDone: number; currentStreak: number }[] }
    expect(list.active[0]).toMatchObject({ weekDone: 2, currentStreak: 0 })
  })
})

describe('GET /api/habits/:id', () => {
  it('404 for a missing habit, 401 without session', async () => {
    expect((await call('/api/habits/12345', { cookie })).status).toBe(404)
    expect((await call('/api/habits/1')).status).toBe(401)
  })

  it('returns the heatmap window of 12 weeks starting on Monday', async () => {
    const h = await createHabit(cookie)
    const body = (await (await call(`/api/habits/${h.id}`, { cookie })).json()) as {
      heatmap: { from: string; to: string }
    }
    expect(body.heatmap).toMatchObject({ from: '2026-09-21', to: '2026-12-11' })
  })
})
