import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, createHabit, putLog, resetDb, seedLog, setStartDate, setupAccount } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z')) // piątek
})
afterEach(() => vi.useRealTimers())

/** Nawyk z serią done 2026-12-08..10 oraz dzisiejszym wpisem `skipped` (przez API). */
async function habitWithSkippedToday(): Promise<number> {
  const h = await createHabit(cookie)
  await setStartDate(h.id, '2026-12-01')
  for (const d of ['2026-12-08', '2026-12-09', '2026-12-10']) await seedLog(h.id, d, 'done')
  expect((await putLog(cookie, h.id, '2026-12-11', { status: 'skipped' })).status).toBe(200)
  return h.id
}

describe('dzisiejszy wpis skipped przerywa obecną serię', () => {
  it('GET /api/habits: currentStreak = 0', async () => {
    const id = await habitWithSkippedToday()
    const res = await call('/api/habits', { cookie })
    const body = (await res.json()) as { active: { id: number; currentStreak: number }[] }
    expect(body.active.find((h) => h.id === id)?.currentStreak).toBe(0)
  })

  it('GET /api/habits/:id: stats.currentStreak = 0, longest zachowana', async () => {
    const id = await habitWithSkippedToday()
    const res = await call(`/api/habits/${id}`, { cookie })
    const body = (await res.json()) as { stats: { currentStreak: number; longestStreak: number } }
    expect(body.stats.currentStreak).toBe(0)
    expect(body.stats.longestStreak).toBe(3)
  })

  it('GET /api/today: seria na karcie (streakBefore + done dziś) = 0', async () => {
    const id = await habitWithSkippedToday()
    const res = await call('/api/today', { cookie })
    const body = (await res.json()) as {
      habits: { items: { id: number; log: { status: string } | null; streakBefore: number }[] }
    }
    const item = body.habits.items.find((i) => i.id === id)!
    expect(item.log?.status).toBe('skipped')
    // klient: seria = log done ? streakBefore + 1 : streakBefore
    expect(item.streakBefore).toBe(0)
  })
})

describe('skipped na dniu nienależnym jest ignorowany', () => {
  it('nawyk pon–śr (dziś piątek): dzisiejszy skipped nie zeruje serii', async () => {
    const h = await createHabit(cookie, { schedule: { type: 'weekdays', days: [0, 1, 2] } })
    await setStartDate(h.id, '2026-12-01')
    for (const d of ['2026-12-07', '2026-12-08', '2026-12-09']) await seedLog(h.id, d, 'done')
    await seedLog(h.id, '2026-12-11', 'skipped')
    const res = await call(`/api/habits/${h.id}`, { cookie })
    const body = (await res.json()) as { stats: { currentStreak: number; longestStreak: number } }
    expect(body.stats.currentStreak).toBe(3)
    expect(body.stats.longestStreak).toBe(3)
    const list = (await (await call('/api/habits', { cookie })).json()) as { active: { id: number; currentStreak: number }[] }
    expect(list.active.find((x) => x.id === h.id)?.currentStreak).toBe(3)
  })
})
