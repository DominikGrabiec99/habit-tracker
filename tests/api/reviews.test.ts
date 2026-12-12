import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, resetDb, setupAccount } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z')) // piątek; bieżący tydzień zaczyna się 2026-12-07
})
afterEach(() => vi.useRealTimers())

const put = (week: string, body: unknown, withCookie = true) =>
  call(`/api/reviews/${week}`, { method: 'PUT', body, cookie: withCookie ? cookie : undefined })

describe('/api/reviews', () => {
  it('requires a session', async () => {
    expect((await call('/api/reviews/2026-12-07')).status).toBe(401)
    expect((await put('2026-12-07', { wentWell: 'x' }, false)).status).toBe(401)
    expect((await call('/api/reviews')).status).toBe(401)
  })

  it('returns null for a week without a review', async () => {
    const res = await call('/api/reviews/2026-12-07', { cookie })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ review: null })
  })

  it('saves, reads, updates and lists reviews', async () => {
    const saved = await put('2026-12-07', { wentWell: '  Spacery  ', toImprove: 'Sen' })
    expect(saved.status).toBe(200)
    expect(((await saved.json()) as { review: { wentWell: string; toImprove: string } }).review).toMatchObject({ wentWell: 'Spacery', toImprove: 'Sen' })
    await put('2026-11-23', { wentWell: 'Dawny' })
    await put('2026-12-07', { wentWell: 'Zmienione', toImprove: null })
    const one = (await (await call('/api/reviews/2026-12-07', { cookie })).json()) as { review: { wentWell: string; toImprove: string | null } }
    expect(one.review).toMatchObject({ wentWell: 'Zmienione', toImprove: null })
    const list = (await (await call('/api/reviews', { cookie })).json()) as { items: { weekStart: string }[] }
    expect(list.items.map((i) => i.weekStart)).toEqual(['2026-12-07', '2026-11-23'])
  })

  it('removes the row when both fields are empty', async () => {
    await put('2026-12-07', { wentWell: 'x' })
    const cleared = await put('2026-12-07', { wentWell: '  ', toImprove: null })
    expect(await cleared.json()).toEqual({ review: null })
    expect(((await (await call('/api/reviews', { cookie })).json()) as { items: unknown[] }).items).toEqual([])
  })

  it('rejects a day that is not a Monday', async () => {
    const res = await put('2026-12-08', { wentWell: 'x' })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: { field: string } }).error.field).toBe('weekStart')
    expect((await call('/api/reviews/2026-12-08', { cookie })).status).toBe(400)
    expect((await put('2026-02-30', { wentWell: 'x' })).status).toBe(400)
  })

  it('rejects a future week', async () => {
    const res = await put('2026-12-14', { wentWell: 'x' })
    expect(res.status).toBe(400)
    expect((await call('/api/reviews/2026-12-14', { cookie })).status).toBe(400)
  })

  it('rejects editing weeks older than the last 4', async () => {
    expect((await put('2026-11-16', { wentWell: 'x' })).status).toBe(200) // 4. tydzień wstecz
    expect((await put('2026-11-09', { wentWell: 'x' })).status).toBe(400)
  })

  it('validates text length', async () => {
    const res = await put('2026-12-07', { wentWell: 'a'.repeat(2001) })
    expect(res.status).toBe(400)
  })
})
