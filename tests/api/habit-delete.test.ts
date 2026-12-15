import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import { todayInWarsaw } from '@/shared/date'
import { call, createGoal, createHabit, putLog, resetDb, setupAccount } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
})

const del = (id: number | string, withCookie = true) => call(`/api/habits/${id}`, { method: 'DELETE', ...(withCookie ? { cookie } : {}) })

describe('DELETE /api/habits/:id', () => {
  it('requires a session (401)', async () => {
    const habit = await createHabit(cookie)
    expect((await del(habit.id, false)).status).toBe(401)
    expect((await call(`/api/habits/${habit.id}`, { cookie })).status).toBe(200)
  })

  it('deletes the habit together with its log history (204)', async () => {
    const habit = await createHabit(cookie)
    const other = await createHabit(cookie, { name: 'Inny' })
    expect((await putLog(cookie, habit.id, todayInWarsaw(), { status: 'done' })).status).toBeLessThan(300)
    await putLog(cookie, other.id, todayInWarsaw(), { status: 'done' })

    expect((await del(habit.id)).status).toBe(204)
    expect((await call(`/api/habits/${habit.id}`, { cookie })).status).toBe(404)
    const logs = await env.DB.prepare('SELECT habit_id FROM habit_logs').all<{ habit_id: number }>()
    expect(logs.results.map((l) => l.habit_id)).toEqual([other.id])
    const list = (await (await call('/api/habits', { cookie })).json()) as { active: { id: number }[]; archived: { id: number }[] }
    expect(list.active.map((h) => h.id)).toEqual([other.id])
  })

  it('also deletes an archived habit', async () => {
    const habit = await createHabit(cookie)
    await call(`/api/habits/${habit.id}/archive`, { cookie, method: 'POST' })
    expect((await del(habit.id)).status).toBe(204)
    const list = (await (await call('/api/habits', { cookie })).json()) as { archived: unknown[] }
    expect(list.archived).toEqual([])
  })

  it('keeps goals but detaches them from the habit', async () => {
    const habit = await createHabit(cookie)
    const goal = await createGoal(cookie, { title: 'Cel z nawykiem', source: 'habit', habitId: habit.id, targetValue: 5 })
    expect((await del(habit.id)).status).toBe(204)
    const row = await env.DB.prepare('SELECT title, habit_id FROM goals WHERE id = ?').bind(goal.id).first<{ title: string; habit_id: number | null }>()
    expect(row).toEqual({ title: 'Cel z nawykiem', habit_id: null })
  })

  it('returns 404 for a missing or non-numeric id', async () => {
    expect((await del(9999)).status).toBe(404)
    expect((await del('abc')).status).toBe(404)
  })
})
