import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BOOL_HABIT, call, createHabit, resetDb, setupAccount, WATER_HABIT } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('fake timers', () => {
  it('controls Date inside the worker pool', async () => {
    vi.setSystemTime(new Date('2026-03-29T00:30:00Z'))
    const habit = await createHabit(cookie)
    expect(habit.startDate).toBe('2026-03-29')
  })
})

describe('POST /api/habits', () => {
  it('creates a bool habit (201) with sort and start_date', async () => {
    const res = await call('/api/habits', { cookie, body: { ...BOOL_HABIT, category: ' Zdrowie ' } })
    expect(res.status).toBe(201)
    const { habit } = (await res.json()) as { habit: Record<string, unknown> }
    expect(habit).toMatchObject({ name: 'Czytanie', type: 'bool', category: 'Zdrowie', sort: 1, startDate: '2026-12-11', schedule: { type: 'daily' } })
    const second = await createHabit(cookie, { name: 'Drugi' })
    expect(second.sort).toBe(2)
  })

  it('creates a quantity habit with decimal comma strings', async () => {
    const habit = await createHabit(cookie, { ...WATER_HABIT, target: '2,5', step: '0,5', unit: 'l' })
    expect(habit).toMatchObject({ target: 2.5, step: 0.5, unit: 'l' })
  })

  it('normalizes 7 weekdays to daily and stores weekdays as days array', async () => {
    const all = await createHabit(cookie, { schedule: { type: 'weekdays', days: [0, 1, 2, 3, 4, 5, 6] } })
    expect(all.schedule).toEqual({ type: 'daily' })
    const some = await createHabit(cookie, { schedule: { type: 'weekdays', days: [4, 0, 2] } })
    expect(some.schedule).toEqual({ type: 'weekdays', days: [0, 2, 4] })
    const weekly = await createHabit(cookie, { schedule: { type: 'per_week', times: 3 } })
    expect(weekly.schedule).toEqual({ type: 'per_week', times: 3 })
  })

  it('returns 400 with field for validation errors', async () => {
    const res = await call('/api/habits', { cookie, body: { ...BOOL_HABIT, name: ' ' } })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: { code: 'VALIDATION_ERROR', message: 'Podaj nazwę nawyku.', field: 'name' } })
    const days = await call('/api/habits', { cookie, body: { ...BOOL_HABIT, schedule: { type: 'weekdays', days: [] } } })
    expect(((await days.json()) as { error: { field: string } }).error.field).toBe('schedule.days')
    const step = await call('/api/habits', { cookie, body: { ...WATER_HABIT, step: 5000 } })
    expect(((await step.json()) as { error: { field: string } }).error.field).toBe('step')
  })

  it('enforces the limit of 50 active habits', async () => {
    for (let i = 0; i < 50; i++) await createHabit(cookie, { name: `N${i}` })
    const res = await call('/api/habits', { cookie, body: BOOL_HABIT })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR')
  }, 60_000)

  it('returns 401 without a session', async () => {
    const res = await call('/api/habits', { body: BOOL_HABIT })
    expect(res.status).toBe(401)
  })
})

describe('PUT /api/habits/:id', () => {
  it('replaces the habit (200)', async () => {
    const h = await createHabit(cookie)
    const res = await call(`/api/habits/${h.id}`, { method: 'PUT', cookie, body: { ...BOOL_HABIT, name: 'Nowa nazwa', schedule: { type: 'per_week', times: 2 } } })
    expect(res.status).toBe(200)
    expect(((await res.json()) as { habit: Record<string, unknown> }).habit).toMatchObject({ name: 'Nowa nazwa', schedule: { type: 'per_week', times: 2 } })
  })

  it('accepts an emoji icon on create and update, and clears the reminder with null', async () => {
    const h = await createHabit(cookie, { icon: '🏃🏽‍♀️', color: 'indigo', reminderTime: '20:00' })
    expect(h).toMatchObject({ icon: '🏃🏽‍♀️', color: 'indigo', reminderTime: '20:00' })
    const res = await call(`/api/habits/${h.id}`, { method: 'PUT', cookie, body: { ...BOOL_HABIT, icon: '🎸', reminderTime: null } })
    expect(res.status).toBe(200)
    const detail = (await (await call(`/api/habits/${h.id}`, { cookie })).json()) as { habit: Record<string, unknown> }
    expect(detail.habit).toMatchObject({ icon: '🎸', reminderTime: null })
    const two = await call('/api/habits', { cookie, body: { ...BOOL_HABIT, icon: '🎸🎸' } })
    expect(two.status).toBe(400)
    expect(((await two.json()) as { error: { field: string } }).error.field).toBe('icon')
  })

  it('stores a custom hex color lowercased and rejects other color formats', async () => {
    const h = await createHabit(cookie, { color: '#FF8800' })
    expect(h.color).toBe('#ff8800')
    const res = await call(`/api/habits/${h.id}`, { method: 'PUT', cookie, body: { ...BOOL_HABIT, color: '#fff' } })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: { field: string } }).error.field).toBe('color')
  })

  it('rejects a type change with field "type"', async () => {
    const h = await createHabit(cookie)
    const res = await call(`/api/habits/${h.id}`, { method: 'PUT', cookie, body: WATER_HABIT })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: { code: 'VALIDATION_ERROR', message: 'Nie można zmienić typu nawyku.', field: 'type' } })
  })

  it('returns 400 for invalid body, 404 for missing, 401 without session', async () => {
    const h = await createHabit(cookie)
    expect((await call(`/api/habits/${h.id}`, { method: 'PUT', cookie, body: { ...BOOL_HABIT, icon: 'nope' } })).status).toBe(400)
    const missing = await call('/api/habits/9999', { method: 'PUT', cookie, body: BOOL_HABIT })
    expect(missing.status).toBe(404)
    expect(((await missing.json()) as { error: { message: string } }).error.message).toBe('Nie znaleziono nawyku.')
    expect((await call(`/api/habits/${h.id}`, { method: 'PUT', body: BOOL_HABIT })).status).toBe(401)
  })
})

describe('archive / restore / order', () => {
  it('archives, hides from active list and restores at the end', async () => {
    const a = await createHabit(cookie, { name: 'A' })
    const b = await createHabit(cookie, { name: 'B' })
    const archive = await call(`/api/habits/${a.id}/archive`, { method: 'POST', cookie })
    expect(archive.status).toBe(200)
    expect(((await archive.json()) as { habit: { archivedAt: string } }).habit.archivedAt).toBe('2026-12-11T10:00:00.000Z')
    const list = (await (await call('/api/habits', { cookie })).json()) as { active: { id: number }[]; archived: { id: number }[] }
    expect(list.active.map((h) => h.id)).toEqual([b.id])
    expect(list.archived.map((h) => h.id)).toEqual([a.id])

    const restore = await call(`/api/habits/${a.id}/restore`, { method: 'POST', cookie })
    expect(restore.status).toBe(200)
    expect(((await restore.json()) as { habit: { sort: number; archivedAt: null } }).habit).toMatchObject({ sort: 3, archivedAt: null })
  })

  it('404 when archiving twice / restoring an active habit / missing, 401 without session', async () => {
    const a = await createHabit(cookie)
    await call(`/api/habits/${a.id}/archive`, { method: 'POST', cookie })
    expect((await call(`/api/habits/${a.id}/archive`, { method: 'POST', cookie })).status).toBe(404)
    await call(`/api/habits/${a.id}/restore`, { method: 'POST', cookie })
    expect((await call('/api/habits/777/archive', { method: 'POST', cookie })).status).toBe(404)
    expect((await call(`/api/habits/${a.id}/archive`, { method: 'POST' })).status).toBe(401)
    expect((await call(`/api/habits/${a.id}/restore`, { method: 'POST' })).status).toBe(401)
  })

  it('restore: 404 for a missing habit, 400 for an active one, both before the 50-habit limit', async () => {
    const a = await createHabit(cookie, { name: 'A' })
    const missing = await call('/api/habits/777/restore', { method: 'POST', cookie })
    expect(missing.status).toBe(404)
    expect(((await missing.json()) as { error: { message: string } }).error.message).toBe('Nie znaleziono nawyku.')
    const active = await call(`/api/habits/${a.id}/restore`, { method: 'POST', cookie })
    expect(active.status).toBe(400)
    expect(((await active.json()) as { error: { code: string; message: string } }).error).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'Nawyk nie jest zarchiwizowany.',
    })
  })

  it('order: ids must be exactly the active habits (400, nothing changes)', async () => {
    const a = await createHabit(cookie, { name: 'A' })
    const b = await createHabit(cookie, { name: 'B' })
    const c = await createHabit(cookie, { name: 'C' })
    await call(`/api/habits/${c.id}/archive`, { method: 'POST', cookie })
    for (const ids of [[b.id, a.id, c.id], [b.id], [b.id, a.id, 999]]) {
      const res = await call('/api/habits/order', { method: 'PUT', cookie, body: { ids } })
      expect(res.status).toBe(400)
      expect(((await res.json()) as { error: { message: string } }).error.message).toBe(
        'Lista nawyków jest nieaktualna. Odśwież i spróbuj ponownie.',
      )
    }
    const list = (await (await call('/api/habits', { cookie })).json()) as { active: { name: string }[] }
    expect(list.active.map((h) => h.name)).toEqual(['A', 'B'])
  })

  it('reorders by array position (204)', async () => {
    const a = await createHabit(cookie, { name: 'A' })
    const b = await createHabit(cookie, { name: 'B' })
    const c = await createHabit(cookie, { name: 'C' })
    const res = await call('/api/habits/order', { method: 'PUT', cookie, body: { ids: [c.id, a.id, b.id] } })
    expect(res.status).toBe(204)
    const list = (await (await call('/api/habits', { cookie })).json()) as { active: { name: string }[] }
    expect(list.active.map((h) => h.name)).toEqual(['C', 'A', 'B'])
  })

  it('order validates body (400) and requires a session (401)', async () => {
    expect((await call('/api/habits/order', { method: 'PUT', cookie, body: { ids: [1, 1] } })).status).toBe(400)
    expect((await call('/api/habits/order', { method: 'PUT', cookie, body: { ids: [] } })).status).toBe(400)
    expect((await call('/api/habits/order', { method: 'PUT', body: { ids: [1] } })).status).toBe(401)
  })
})

describe('GET /api/habits', () => {
  it('returns empty lists and the current week', async () => {
    const res = await call('/api/habits', { cookie })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ active: [], archived: [], week: { start: '2026-12-07', end: '2026-12-13', today: '2026-12-11' } })
  })

  it('returns 401 without a session', async () => {
    expect((await call('/api/habits')).status).toBe(401)
  })
})
