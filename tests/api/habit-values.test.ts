import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addDays } from '@/shared/date'
import type { HabitValuesResponse } from '@/shared/schemas/habits'
import type { StatsResponse } from '@/shared/schemas/stats'
import type { TodayResponse } from '@/shared/schemas/today'
import { call, createHabit, resetDb, seedLog, setStartDate, setupAccount, WATER_HABIT } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z')) // piątek
})
afterEach(() => vi.useRealTimers())

async function water(start = '2026-12-01', overrides: Record<string, unknown> = {}) {
  const h = await createHabit(cookie, { ...WATER_HABIT, ...overrides })
  await setStartDate(h.id, start)
  return h
}

async function values(id: number, query = ''): Promise<HabitValuesResponse> {
  const res = await call(`/api/habits/${id}/values${query}`, { cookie })
  expect(res.status).toBe(200)
  return (await res.json()) as HabitValuesResponse
}

const point = (v: HabitValuesResponse, date: string) => v.points.find((p) => p.date === date)?.value

describe('GET /api/habits/:id/values — dostęp i walidacja', () => {
  it('requires a session', async () => {
    const h = await water()
    expect((await call(`/api/habits/${h.id}/values`)).status).toBe(401)
  })

  it('rejects an unknown range, a bool habit and a missing habit', async () => {
    const h = await water()
    const bad = await call(`/api/habits/${h.id}/values?range=1y`, { cookie })
    expect(bad.status).toBe(400)
    expect(((await bad.json()) as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR')
    const bool = await createHabit(cookie)
    expect((await call(`/api/habits/${bool.id}/values`, { cookie })).status).toBe(400)
    expect((await call('/api/habits/9999/values', { cookie })).status).toBe(404)
  })
})

describe('GET /api/habits/:id/values — 30 dni', () => {
  it('counts due days without a log as 0, skips today until logged and days before start_date', async () => {
    const h = await water('2026-12-01')
    await seedLog(h.id, '2026-12-09', 'done', 2000)
    await seedLog(h.id, '2026-12-10', 'partial', 1000)
    const v = await values(h.id)
    expect(v).toMatchObject({ range: '30d', from: '2026-11-12', to: '2026-12-11', target: 2000, unit: 'ml', days: 10, average: 300, achievedRate: 10 })
    expect(v.points).toHaveLength(30)
    expect(point(v, '2026-12-05')).toBe(0)
    expect(point(v, '2026-12-10')).toBe(1000)
    expect(point(v, '2026-11-30')).toBeNull()
    expect(point(v, '2026-12-11')).toBeNull()
    expect(v.prevAverage).toBeNull()
    expect(v.delta).toBeNull()
  })

  it('includes today once it has a log', async () => {
    const h = await water('2026-12-01')
    await seedLog(h.id, '2026-12-11', 'partial', 1100)
    const v = await values(h.id)
    expect(v.days).toBe(11)
    expect(point(v, '2026-12-11')).toBe(1100)
    expect(v.average).toBe(100)
  })

  it('leaves freeze and skipped days out of the average', async () => {
    const h = await water('2026-12-01')
    await seedLog(h.id, '2026-12-09', 'done', 2000)
    await seedLog(h.id, '2026-12-08', 'freeze', 0)
    await seedLog(h.id, '2026-12-07', 'skipped', 0)
    const v = await values(h.id)
    expect(v.days).toBe(8)
    expect(v.average).toBe(250)
    expect(point(v, '2026-12-08')).toBeNull()
    expect(point(v, '2026-12-07')).toBeNull()
    expect(v.achievedRate).toBe(13)
  })

  it('counts only scheduled weekdays and ignores logs on other days', async () => {
    const h = await water('2026-12-01', { schedule: { type: 'weekdays', days: [0, 2, 4] } })
    await seedLog(h.id, '2026-12-07', 'done', 2000)
    await seedLog(h.id, '2026-12-09', 'partial', 1000)
    await seedLog(h.id, '2026-12-08', 'partial', 500) // wtorek — poza harmonogramem
    const v = await values(h.id)
    // Należne: śr 2.12, pt 4.12, pn 7.12, śr 9.12 (dziś, pt 11.12, bez wpisu)
    expect(v.days).toBe(4)
    expect(v.average).toBe(750)
    expect(point(v, '2026-12-02')).toBe(0)
    expect(point(v, '2026-12-03')).toBeNull()
    expect(point(v, '2026-12-08')).toBeNull()
  })

  it('compares the average with the previous 30 days', async () => {
    const h = await water('2026-10-13')
    for (let i = 0; i < 10; i++) await seedLog(h.id, addDays('2026-10-13', i), 'partial', 1000)
    await seedLog(h.id, '2026-12-10', 'done', 2000)
    const v = await values(h.id)
    expect(v.prevAverage).toBe(333.333)
    expect(v.average).toBe(68.966)
    expect(v.delta).toBe(-264.367)
  })
})

describe('GET /api/habits/:id/values — 12 tygodni', () => {
  it('returns weekly daily-averages computed in SQL', async () => {
    const h = await water('2026-09-01')
    await seedLog(h.id, '2026-12-07', 'partial', 400)
    await seedLog(h.id, '2026-12-08', 'partial', 800)
    const v = await values(h.id, '?range=12w')
    expect(v).toMatchObject({ range: '12w', from: '2026-09-21', to: '2026-12-11' })
    expect(v.points).toHaveLength(12)
    expect(v.points.at(-1)).toEqual({ date: '2026-12-07', value: 300 }) // 1200 / 4 dni należne (pn–czw)
    expect(v.points[0]).toEqual({ date: '2026-09-21', value: 0 })
  })

  it('clips the first week to start_date and drops freeze days', async () => {
    const h = await water('2026-12-01')
    await seedLog(h.id, '2026-12-01', 'partial', 600)
    await seedLog(h.id, '2026-12-02', 'freeze', 0)
    const v = await values(h.id, '?range=12w')
    expect(v.points.find((p) => p.date === '2026-11-30')?.value).toBe(120) // 600 / 5: dni od wt 1.12 do nd 6.12 = 6, minus freeze 2.12
  })
})

describe('progresja celu', () => {
  async function detailProgression(id: number) {
    const res = await call(`/api/habits/${id}`, { cookie })
    expect(res.status).toBe(200)
    return ((await res.json()) as { progression: { suggestedTarget: number } | null }).progression
  }
  const days = ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']
  async function seedWeek(id: number, skip: string[] = []) {
    for (const d of days) if (!skip.includes(d)) await seedLog(id, d, 'done', 2000)
  }

  it('suggests target + step after 7 due days in a row at the goal', async () => {
    const h = await water('2026-11-01')
    await seedWeek(h.id)
    expect(await detailProgression(h.id)).toEqual({ suggestedTarget: 2250 })
    const today = (await (await call('/api/today', { cookie })).json()) as TodayResponse
    expect(today.habits.items[0]?.progression).toEqual({ suggestedTarget: 2250 })
  })

  it('does not suggest when the streak is broken or a day is missing', async () => {
    const h = await water('2026-11-01')
    await seedWeek(h.id, ['2026-12-07'])
    await seedLog(h.id, '2026-12-07', 'partial', 1999)
    expect(await detailProgression(h.id)).toBeNull()
    const g = await water('2026-11-01', { name: 'Druga' })
    await seedWeek(g.id, ['2026-12-04'])
    expect(await detailProgression(g.id)).toBeNull()
  })

  it('does not suggest across a freeze or skipped day', async () => {
    const h = await water('2026-11-01')
    await seedWeek(h.id, ['2026-12-06'])
    await seedLog(h.id, '2026-12-06', 'freeze', 0)
    expect(await detailProgression(h.id)).toBeNull()
  })

  it('needs 7 due days since start_date and ignores bool and per_week habits', async () => {
    const young = await water('2026-12-05')
    await seedWeek(young.id)
    expect(await detailProgression(young.id)).toBeNull()
    const weekly = await water('2026-11-01', { name: 'Tygodniowy', schedule: { type: 'per_week', times: 3 } })
    await seedWeek(weekly.id)
    expect(await detailProgression(weekly.id)).toBeNull()
    expect(await detailProgression((await createHabit(cookie)).id)).toBeNull()
  })

  it('uses the last 7 scheduled days only and disappears after raising the target', async () => {
    const h = await water('2026-11-01', { schedule: { type: 'weekdays', days: [0, 2, 4] } })
    for (const d of ['2026-12-09', '2026-12-07', '2026-12-04', '2026-12-02', '2026-11-30', '2026-11-27', '2026-11-25']) {
      await seedLog(h.id, d, 'done', 2000)
    }
    expect(await detailProgression(h.id)).toEqual({ suggestedTarget: 2250 })
    const put = await call(`/api/habits/${h.id}`, { method: 'PUT', cookie, body: { ...WATER_HABIT, schedule: { type: 'weekdays', days: [0, 2, 4] }, target: 2250 } })
    expect(put.status).toBe(200)
    expect(await detailProgression(h.id)).toBeNull()
  })
})

describe('GET /api/stats — nawyki ilościowe', () => {
  async function stats(query: string): Promise<StatsResponse> {
    const res = await call(`/api/stats?${query}`, { cookie })
    expect(res.status).toBe(200)
    return (await res.json()) as StatsResponse
  }

  it('lists the average per due day against the target for active quantity habits only', async () => {
    const h = await water('2026-12-01')
    await seedLog(h.id, '2026-12-07', 'done', 2000)
    await seedLog(h.id, '2026-12-08', 'partial', 1000)
    await seedLog(h.id, '2026-12-10', 'partial', 1000)
    const bool = await createHabit(cookie)
    await seedLog(bool.id, '2026-12-07', 'done')
    const weekly = await water('2026-12-01', { name: 'Tygodniowy', schedule: { type: 'per_week', times: 3 } })
    await seedLog(weekly.id, '2026-12-07', 'done', 2000)
    const old = await water('2026-12-01', { name: 'Stary' })
    await call(`/api/habits/${old.id}/archive`, { method: 'POST', cookie })

    const body = await stats('range=week')
    expect(body.quantity).toEqual([{ habitId: h.id, name: 'Woda', unit: 'ml', target: 2000, average: 1000, percent: 50, days: 4 }])
  })

  it('skips freeze days and returns an empty list without quantity habits', async () => {
    const h = await water('2026-12-01')
    await seedLog(h.id, '2026-12-07', 'done', 2000)
    await seedLog(h.id, '2026-12-08', 'freeze', 0)
    const q = (await stats('range=week')).quantity[0]
    expect(q).toMatchObject({ days: 3, average: 666.667, percent: 33 })
    await call(`/api/habits/${h.id}/archive`, { method: 'POST', cookie })
    expect((await stats('range=week')).quantity).toEqual([])
  })
})
