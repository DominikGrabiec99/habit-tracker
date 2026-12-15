import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, createHabit, putLog, resetDb, seedLog, setupAccount, WATER_HABIT } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z'))
})
afterEach(() => vi.useRealTimers())

const del = (id: number, date: string, withSession = true) =>
  call(`/api/habits/${id}/logs/${date}`, { method: 'DELETE', cookie: withSession ? cookie : undefined })

describe('PUT /api/habits/:id/logs/:date', () => {
  it('bool: done / skipped / freeze are stored and overwrite each other', async () => {
    const h = await createHabit(cookie)
    const done = await putLog(cookie, h.id, '2026-12-11', { status: 'done' })
    expect(done.status).toBe(200)
    expect(await done.json()).toEqual({ log: { date: '2026-12-11', status: 'done', value: 1 } })
    const skipped = await putLog(cookie, h.id, '2026-12-11', { status: 'skipped' })
    expect(await skipped.json()).toEqual({ log: { date: '2026-12-11', status: 'skipped', value: 0 } })
    const freeze = await putLog(cookie, h.id, '2026-12-11', { status: 'freeze' })
    expect(((await freeze.json()) as { log: { status: string } }).log.status).toBe('freeze')
  })

  it('quantity: value < target is partial, >= target is done, 0 removes the row', async () => {
    const h = await createHabit(cookie, WATER_HABIT)
    const partial = await putLog(cookie, h.id, '2026-12-11', { value: 500 })
    expect(await partial.json()).toEqual({ log: { date: '2026-12-11', status: 'partial', value: 500 } })
    const full = await putLog(cookie, h.id, '2026-12-11', { value: 2000 })
    expect(((await full.json()) as { log: { status: string } }).log.status).toBe('done')
    const zero = await putLog(cookie, h.id, '2026-12-11', { value: 0 })
    expect(zero.status).toBe(204)
    const detail = (await (await call(`/api/habits/${h.id}`, { cookie })).json()) as { heatmap: { logs: unknown[] } }
    expect(detail.heatmap.logs).toEqual([])
  })

  it('quantity: {status: done} sets value to target; rounds to 3 decimals', async () => {
    const h = await createHabit(cookie, WATER_HABIT)
    const done = await putLog(cookie, h.id, '2026-12-11', { status: 'done' })
    expect(await done.json()).toEqual({ log: { date: '2026-12-11', status: 'done', value: 2000 } })
    const dec = await putLog(cookie, h.id, '2026-12-11', { value: 0.1 + 0.2 })
    expect(((await dec.json()) as { log: { value: number } }).log.value).toBe(0.3)
  })

  it('bool habit rejects {value} with 400 on field value', async () => {
    const h = await createHabit(cookie)
    const res = await putLog(cookie, h.id, '2026-12-11', { value: 3 })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: { field: string } }).error.field).toBe('value')
  })

  it('accepts dates in today-30..today only', async () => {
    const h = await createHabit(cookie)
    expect((await putLog(cookie, h.id, '2026-11-11', { status: 'done' })).status).toBe(200)
    for (const date of ['2026-11-10', '2026-12-12']) {
      const res = await putLog(cookie, h.id, date, { status: 'done' })
      expect(res.status).toBe(400)
      expect(((await res.json()) as { error: { field: string } }).error.field).toBe('date')
    }
  })

  it('rejects malformed and impossible dates', async () => {
    const h = await createHabit(cookie)
    for (const date of ['abc', '2026-13-01', '2026-02-30', '2026-1-1']) {
      expect((await putLog(cookie, h.id, date, { status: 'done' })).status).toBe(400)
    }
  })

  it('rejects invalid body (400)', async () => {
    const h = await createHabit(cookie)
    expect((await putLog(cookie, h.id, '2026-12-11', { status: 'partial' })).status).toBe(400)
    expect((await putLog(cookie, h.id, '2026-12-11', {})).status).toBe(400)
    expect((await putLog(cookie, h.id, '2026-12-11', { value: -1 })).status).toBe(400)
  })

  it('a log before start_date lowers start_date', async () => {
    const h = await createHabit(cookie)
    expect(h.startDate).toBe('2026-12-11')
    await putLog(cookie, h.id, '2026-12-08', { status: 'done' })
    const detail = (await (await call(`/api/habits/${h.id}`, { cookie })).json()) as { habit: { startDate: string } }
    expect(detail.habit.startDate).toBe('2026-12-08')
    await putLog(cookie, h.id, '2026-12-10', { status: 'done' })
    const again = (await (await call(`/api/habits/${h.id}`, { cookie })).json()) as { habit: { startDate: string } }
    expect(again.habit.startDate).toBe('2026-12-08')
  })

  it('404 for missing or archived habit, 401 without session', async () => {
    const h = await createHabit(cookie)
    expect((await putLog(cookie, 9999, '2026-12-11', { status: 'done' })).status).toBe(404)
    await call(`/api/habits/${h.id}/archive`, { method: 'POST', cookie })
    expect((await putLog(cookie, h.id, '2026-12-11', { status: 'done' })).status).toBe(404)
    const res = await call(`/api/habits/${h.id}/logs/2026-12-11`, { method: 'PUT', body: { status: 'done' } })
    expect(res.status).toBe(401)
  })

  it('uses the Warsaw day: 23:30 UTC in winter is already the next day', async () => {
    const h = await createHabit(cookie)
    vi.setSystemTime(new Date('2026-12-11T23:30:00Z'))
    expect((await putLog(cookie, h.id, '2026-12-12', { status: 'done' })).status).toBe(200)
    expect((await putLog(cookie, h.id, '2026-12-13', { status: 'done' })).status).toBe(400)
  })
})

describe('DELETE /api/habits/:id/logs/:date', () => {
  it('removes a log and is idempotent (204)', async () => {
    const h = await createHabit(cookie)
    await putLog(cookie, h.id, '2026-12-11', { status: 'done' })
    expect((await del(h.id, '2026-12-11')).status).toBe(204)
    expect((await del(h.id, '2026-12-11')).status).toBe(204)
    const detail = (await (await call(`/api/habits/${h.id}`, { cookie })).json()) as { heatmap: { logs: unknown[] } }
    expect(detail.heatmap.logs).toHaveLength(0)
  })

  it('400 for a date outside the window, 404 for missing habit, 401 without session', async () => {
    const h = await createHabit(cookie)
    expect((await del(h.id, '2026-11-01')).status).toBe(400)
    expect((await del(9999, '2026-12-11')).status).toBe(404)
    expect((await del(h.id, '2026-12-11', false)).status).toBe(401)
  })

  it('does not touch logs of other habits or dates', async () => {
    const a = await createHabit(cookie, { name: 'A' })
    const b = await createHabit(cookie, { name: 'B' })
    await seedLog(a.id, '2026-12-10', 'done')
    await putLog(cookie, a.id, '2026-12-11', { status: 'done' })
    await putLog(cookie, b.id, '2026-12-11', { status: 'done' })
    await del(a.id, '2026-12-11')
    const detailA = (await (await call(`/api/habits/${a.id}`, { cookie })).json()) as { heatmap: { logs: { date: string }[] } }
    const detailB = (await (await call(`/api/habits/${b.id}`, { cookie })).json()) as { heatmap: { logs: { date: string }[] } }
    expect(detailA.heatmap.logs.map((l) => l.date)).toEqual(['2026-12-10'])
    expect(detailB.heatmap.logs.map((l) => l.date)).toEqual(['2026-12-11'])
  })
})
