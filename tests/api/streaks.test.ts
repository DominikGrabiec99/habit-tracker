import { env } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dueOrdinalSql } from '@/db/queries/streaks'
import { addDays, dayNumber } from '@/shared/date'
import { dueOrdinal } from '@/shared/habits'
import { call, createHabit, resetDb, seedLog, setStartDate, setupAccount } from '../setup/helpers'

let cookie: string

interface Detail {
  stats: { unit: 'days' | 'weeks'; currentStreak: number; longestStreak: number; completionRate: number | null }
  heatmap: { from: string; to: string; logs: { date: string; status: string }[] }
}

async function detail(id: number): Promise<Detail> {
  const res = await call(`/api/habits/${id}`, { cookie })
  expect(res.status).toBe(200)
  return (await res.json()) as Detail
}

async function seed(id: number, entries: Record<string, string>) {
  for (const [date, status] of Object.entries(entries)) await seedLog(id, date, status)
}

/** Kolejne dni od `from`: litery D (done), F (freeze), S (skipped), `.` (brak wpisu). */
async function seedPattern(id: number, from: string, pattern: string) {
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i]
    const status = ch === 'D' ? 'done' : ch === 'F' ? 'freeze' : ch === 'S' ? 'skipped' : null
    if (status) await seedLog(id, addDays(from, i), status)
  }
}

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z')) // piątek
})
afterEach(() => vi.useRealTimers())

describe('daily streaks', () => {
  it('is zero without logs', async () => {
    const h = await createHabit(cookie)
    expect((await detail(h.id)).stats).toMatchObject({ unit: 'days', currentStreak: 0, longestStreak: 0 })
  })

  it('counts consecutive done days including today', async () => {
    const h = await createHabit(cookie)
    await setStartDate(h.id, '2026-12-01')
    await seedPattern(h.id, '2026-12-09', 'DDD')
    expect((await detail(h.id)).stats).toMatchObject({ currentStreak: 3, longestStreak: 3 })
  })

  it('does not break when today is not done yet', async () => {
    const h = await createHabit(cookie)
    await setStartDate(h.id, '2026-12-01')
    await seedPattern(h.id, '2026-12-08', 'DDD')
    expect((await detail(h.id)).stats.currentStreak).toBe(3)
  })

  it('a missed day breaks the current run; longest differs from current', async () => {
    const h = await createHabit(cookie)
    await setStartDate(h.id, '2026-12-01')
    await seedPattern(h.id, '2026-12-05', 'DDD.DD')
    expect((await detail(h.id)).stats).toMatchObject({ currentStreak: 2, longestStreak: 3 })
  })

  it('a day missed yesterday means the streak is over (current 0)', async () => {
    const h = await createHabit(cookie)
    await setStartDate(h.id, '2026-12-01')
    await seedPattern(h.id, '2026-12-05', 'DDD.')
    expect((await detail(h.id)).stats).toMatchObject({ currentStreak: 0, longestStreak: 3 })
  })

  it('skipped breaks the streak', async () => {
    const h = await createHabit(cookie)
    await setStartDate(h.id, '2026-12-01')
    await seedPattern(h.id, '2026-12-07', 'DDSDD')
    expect((await detail(h.id)).stats).toMatchObject({ currentStreak: 2, longestStreak: 2 })
  })

  it('freeze bridges the gap without extending the streak', async () => {
    const h = await createHabit(cookie)
    await setStartDate(h.id, '2026-12-01')
    await seedPattern(h.id, '2026-12-08', 'DFDD')
    expect((await detail(h.id)).stats).toMatchObject({ currentStreak: 3, longestStreak: 3 })
  })

  it('weekdays: non-due days do not break and logs on them are ignored (Saturday bonus)', async () => {
    const h = await createHabit(cookie, { schedule: { type: 'weekdays', days: [0, 1, 2, 3, 4] } })
    await setStartDate(h.id, '2026-12-01')
    vi.setSystemTime(new Date('2026-12-14T09:00:00Z')) // poniedziałek
    await seed(h.id, { '2026-12-10': 'done', '2026-12-11': 'done', '2026-12-12': 'done', '2026-12-14': 'done' })
    expect((await detail(h.id)).stats).toMatchObject({ currentStreak: 3, longestStreak: 3 })
  })

  it('weekdays: weekend without logs does not break; today (Sunday) is not due', async () => {
    const h = await createHabit(cookie, { schedule: { type: 'weekdays', days: [0, 1, 2, 3, 4] } })
    await setStartDate(h.id, '2026-12-01')
    vi.setSystemTime(new Date('2026-12-13T09:00:00Z')) // niedziela
    await seed(h.id, { '2026-12-10': 'done', '2026-12-11': 'done' })
    expect((await detail(h.id)).stats.currentStreak).toBe(2)
  })

  it('weekdays: a missed due day breaks', async () => {
    const h = await createHabit(cookie, { schedule: { type: 'weekdays', days: [0, 2, 4] } }) // pn śr pt
    await setStartDate(h.id, '2026-11-20')
    await seed(h.id, { '2026-12-04': 'done', '2026-12-07': 'done', '2026-12-11': 'done' }) // brak środy 9.12
    expect((await detail(h.id)).stats).toMatchObject({ currentStreak: 1, longestStreak: 2 })
  })

  it('works across the spring DST switch (2026-03-29)', async () => {
    const h = await createHabit(cookie)
    vi.setSystemTime(new Date('2026-03-29T10:00:00Z'))
    await setStartDate(h.id, '2026-03-20')
    await seedPattern(h.id, '2026-03-27', 'DDD')
    expect((await detail(h.id)).stats).toMatchObject({ currentStreak: 3, longestStreak: 3 })
  })

  it('works across the autumn DST switch (2026-10-25)', async () => {
    const h = await createHabit(cookie)
    vi.setSystemTime(new Date('2026-10-26T10:00:00Z'))
    await setStartDate(h.id, '2026-10-20')
    await seedPattern(h.id, '2026-10-23', 'DDDD')
    expect((await detail(h.id)).stats).toMatchObject({ currentStreak: 4, longestStreak: 4 })
  })

  it('detail counts beyond the 120-day list window', async () => {
    const h = await createHabit(cookie)
    await setStartDate(h.id, '2025-01-01')
    const from = addDays('2026-12-11', -499)
    await seedPattern(h.id, from, 'D'.repeat(500))
    expect((await detail(h.id)).stats).toMatchObject({ currentStreak: 500, longestStreak: 500 })
    const today = (await (await call('/api/today', { cookie })).json()) as { habits: { items: { streakBefore: number; streakCapped: boolean }[] } }
    // lista/Dziś liczą w oknie 120 dni (+1 dzień granicy) i oznaczają serię jako uciętą
    expect(today.habits.items[0]?.streakBefore).toBeLessThanOrEqual(121)
    expect(today.habits.items[0]?.streakBefore).toBeGreaterThan(110)
    expect(today.habits.items[0]?.streakCapped).toBe(true)
  }, 30_000)
})

describe('weekly streaks (per_week = 3)', () => {
  async function weekly() {
    const h = await createHabit(cookie, { schedule: { type: 'per_week', times: 3 } })
    return h
  }

  it('counts successful weeks; the current unfinished week does not break', async () => {
    const h = await weekly()
    await setStartDate(h.id, '2026-11-01')
    await seed(h.id, {
      '2026-11-10': 'done', '2026-11-11': 'done', // tydzień 9.11: 2 -> przerywa
      '2026-11-16': 'done', '2026-11-17': 'done', '2026-11-18': 'done',
      '2026-11-23': 'done', '2026-11-24': 'done', '2026-11-25': 'done',
      '2026-11-30': 'done', '2026-12-01': 'done', '2026-12-02': 'done',
      '2026-12-07': 'done', // bieżący: 1/3
    })
    expect((await detail(h.id)).stats).toMatchObject({ unit: 'weeks', currentStreak: 3, longestStreak: 3 })
  })

  it('the current week counts after reaching the target', async () => {
    const h = await weekly()
    await setStartDate(h.id, '2026-11-23')
    await seed(h.id, {
      '2026-11-30': 'done', '2026-12-01': 'done', '2026-12-02': 'done',
      '2026-12-07': 'done', '2026-12-08': 'done', '2026-12-09': 'done',
    })
    expect((await detail(h.id)).stats.currentStreak).toBe(2)
  })

  it('a week with done + freeze >= target is neutral (bridges, adds nothing)', async () => {
    const h = await weekly()
    await setStartDate(h.id, '2026-11-09')
    await seed(h.id, {
      '2026-11-16': 'done', '2026-11-17': 'done', '2026-11-18': 'done',
      '2026-11-23': 'done', '2026-11-24': 'done', '2026-11-25': 'freeze',
      '2026-11-30': 'done', '2026-12-01': 'done', '2026-12-02': 'done',
    })
    expect((await detail(h.id)).stats).toMatchObject({ currentStreak: 2, longestStreak: 2 })
  })

  it('a failed week (below target, no freeze) breaks the streak', async () => {
    const h = await weekly()
    await setStartDate(h.id, '2026-11-09')
    await seed(h.id, {
      '2026-11-16': 'done', '2026-11-17': 'done', '2026-11-18': 'done',
      '2026-11-23': 'done', '2026-11-24': 'done',
      '2026-11-30': 'done', '2026-12-01': 'done', '2026-12-02': 'done',
    })
    expect((await detail(h.id)).stats).toMatchObject({ currentStreak: 1, longestStreak: 1 })
  })

  it('the first week (containing start_date) is neutral even when incomplete', async () => {
    const h = await weekly()
    await setStartDate(h.id, '2026-11-26') // czwartek
    await seed(h.id, {
      '2026-11-26': 'done',
      '2026-11-30': 'done', '2026-12-01': 'done', '2026-12-02': 'done',
    })
    expect((await detail(h.id)).stats).toMatchObject({ currentStreak: 1, longestStreak: 1 })
  })

  it('a week with no logs at all breaks the streak', async () => {
    const h = await weekly()
    await setStartDate(h.id, '2026-11-09')
    await seed(h.id, {
      '2026-11-16': 'done', '2026-11-17': 'done', '2026-11-18': 'done',
      '2026-12-01': 'done', '2026-12-02': 'done', '2026-12-03': 'done',
    })
    expect((await detail(h.id)).stats).toMatchObject({ currentStreak: 1, longestStreak: 1 })
  })
})

describe('completion rate', () => {
  it('is null for a new habit without entries', async () => {
    const h = await createHabit(cookie)
    expect((await detail(h.id)).stats.completionRate).toBeNull()
  })

  it('daily: clipped to start_date, freeze outside the denominator, today only with an entry', async () => {
    const h = await createHabit(cookie)
    await setStartDate(h.id, '2026-12-04')
    await seedPattern(h.id, '2026-12-04', 'DDDSF..')
    expect((await detail(h.id)).stats.completionRate).toBeCloseTo(3 / 6)
    await seedLog(h.id, '2026-12-11', 'done')
    expect((await detail(h.id)).stats.completionRate).toBeCloseTo(4 / 7)
  })

  it('weekdays: only due days are counted', async () => {
    const h = await createHabit(cookie, { schedule: { type: 'weekdays', days: [0, 1, 2, 3, 4] } })
    await setStartDate(h.id, '2026-12-05') // sobota
    // należne do wczoraj: pn 7, wt 8, śr 9, czw 10 = 4; zrobione 2; wpis w sobotę ignorowany
    await seed(h.id, { '2026-12-05': 'done', '2026-12-07': 'done', '2026-12-08': 'done' })
    expect((await detail(h.id)).stats.completionRate).toBeCloseTo(2 / 4)
  })

  it('per_week: full weeks, neutral weeks excluded, current week only after success', async () => {
    const h = await createHabit(cookie, { schedule: { type: 'per_week', times: 3 } })
    await setStartDate(h.id, '2026-11-16')
    await seed(h.id, {
      '2026-11-16': 'done', '2026-11-17': 'done', '2026-11-18': 'done', // zaliczony
      '2026-11-24': 'done', // 1 -> niezaliczony
      '2026-12-01': 'done', '2026-12-02': 'done', '2026-12-03': 'freeze', // neutralny
      '2026-12-07': 'done', // bieżący, niezaliczony
    })
    expect((await detail(h.id)).stats.completionRate).toBeCloseTo(1 / 2)
    await seed(h.id, { '2026-12-08': 'done', '2026-12-09': 'done' })
    expect((await detail(h.id)).stats.completionRate).toBeCloseTo(2 / 3)
  })
})

describe('SQL ordinal parity', () => {
  it('dueOrdinalSql equals dueOrdinal for many days and masks', async () => {
    const masks = [127, 1, 0b0011111, 0b1100000, 0b1010101, 0b0100010, 0b1000000]
    const start = dayNumber('2026-01-01')
    for (const mask of masks) {
      const exprs: string[] = []
      const days: number[] = []
      for (let i = 0; i < 50; i++) {
        const d = start + i * 7 + (i % 7) + Math.floor(i / 3)
        days.push(d)
        exprs.push(`${dueOrdinalSql(String(d), String(mask))} AS c${i}`)
      }
      const row = await env.DB.prepare(`SELECT ${exprs.join(', ')}`).first<Record<string, number>>()
      days.forEach((d, i) => expect(row?.[`c${i}`], `d=${d} mask=${mask}`).toBe(dueOrdinal(d, mask)))
    }
  })
})

describe('okno serii na liście (STREAK_WINDOW_DAYS)', () => {
  it('seria dłuższa niż okno: lista zwraca wartość uciętą z currentStreakCapped, szczegół dokładną', async () => {
    const h = await createHabit(cookie)
    await setStartDate(h.id, '2026-07-01')
    for (let i = 0; i < 130; i++) await seedLog(h.id, addDays('2026-12-11', -i), 'done')
    const list = (await (await call('/api/habits', { cookie })).json()) as {
      active: { id: number; currentStreak: number; currentStreakCapped: boolean }[]
    }
    const item = list.active.find((x) => x.id === h.id)
    expect(item?.currentStreakCapped).toBe(true)
    expect(item?.currentStreak).toBeLessThan(130)
    expect((await detail(h.id)).stats.currentStreak).toBe(130)
  })

  it('krótka seria nie jest oznaczona jako ucięta', async () => {
    const h = await createHabit(cookie)
    await setStartDate(h.id, '2026-12-01')
    await seed(h.id, { '2026-12-09': 'done', '2026-12-10': 'done' })
    const list = (await (await call('/api/habits', { cookie })).json()) as {
      active: { id: number; currentStreak: number; currentStreakCapped: boolean }[]
    }
    expect(list.active.find((x) => x.id === h.id)).toMatchObject({ currentStreak: 2, currentStreakCapped: false })
  })
})
