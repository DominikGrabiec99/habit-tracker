import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, createHabit, createTag, createTask, putLog, resetDb, seedLog, seedTask, setStartDate, setupAccount, WATER_HABIT } from '../setup/helpers'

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
  tasks: { items: { id: number; title: string; date: string; status: string }[]; overdue: { id: number; title: string; date: string; status: string }[]; tags: { id: number }[] }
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
    expect(await today()).toEqual({ date: '2026-12-11', plan: { items: [] }, goals: { items: [] }, journal: null, habits: { items: [] }, tasks: { items: [], overdue: [], tags: [] } })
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

describe('GET /api/today — tasks', () => {
  it('lists today tasks (any status), overdue open tasks and tags; subtasks are not rows', async () => {
    const tag = await createTag(cookie)
    const a = await createTask(cookie, { title: 'Dziś', date: '2026-12-11', startTime: '09:30' })
    const b = await createTask(cookie, { title: 'Zrobione dziś', date: '2026-12-11' })
    await call(`/api/tasks/${b.id}/status`, { method: 'PATCH', cookie, body: { status: 'done' } })
    await call(`/api/tasks/${a.id}/subtasks`, { cookie, body: { title: 'Pod' } })
    const late = await createTask(cookie, { title: 'Zaległe', date: '2026-12-09' })
    await createTask(cookie, { title: 'Jutro', date: '2026-12-12' })
    await createTask(cookie, { title: 'Bez daty' })
    const body = await today()
    expect(body.tasks.items.map((t) => t.id)).toEqual([a.id, b.id])
    expect(body.tasks.overdue.map((t) => t.id)).toEqual([late.id])
    expect(body.tasks.tags.map((t) => t.id)).toEqual([tag.id])
    expect(body.habits.items).toEqual([])
  })

  it('keeps overdue tasks done today (since Warsaw midnight) but not done yesterday', async () => {
    const doneToday = await seedTask({ title: 'wczorajsze, zrobione dziś', date: '2026-12-08', status: 'done', completedAt: '2026-12-10T23:10:00.000Z' })
    await seedTask({ title: 'zrobione wczoraj', date: '2026-12-08', status: 'done', completedAt: '2026-12-10T22:50:00.000Z' })
    const todo = await seedTask({ title: 'otwarte', date: '2026-12-07' })
    const body = await today()
    expect(body.tasks.overdue.map((t) => t.id)).toEqual([todo, doneToday])
  })

  it('respects the DST day start (2026-03-29 is 23 h long)', async () => {
    vi.setSystemTime(new Date('2026-03-28T23:30:00Z')) // 29 marca, 00:30 w Warszawie
    const inToday = await seedTask({ date: '2026-03-20', status: 'done', completedAt: '2026-03-28T23:10:00.000Z' })
    await seedTask({ date: '2026-03-20', status: 'done', completedAt: '2026-03-28T22:50:00.000Z' })
    const dueToday = await seedTask({ date: '2026-03-29' })
    const body = await today()
    expect(body.date).toBe('2026-03-29')
    expect(body.tasks.items.map((t) => t.id)).toEqual([dueToday])
    expect(body.tasks.overdue.map((t) => t.id)).toEqual([inToday])
  })

  it('orders today by time (empty last), then priority', async () => {
    const plain = await createTask(cookie, { date: '2026-12-11' })
    const high = await createTask(cookie, { date: '2026-12-11', priority: 'high' })
    const timed = await createTask(cookie, { date: '2026-12-11', startTime: '18:00' })
    expect((await today()).tasks.items.map((t) => t.id)).toEqual([timed.id, high.id, plain.id])
  })
})
