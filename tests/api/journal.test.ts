import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from 'cloudflare:workers'
import { addDays } from '@/shared/date'
import { call, resetDb, setupAccount } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z'))
})
afterEach(() => vi.useRealTimers())

interface Entry {
  date: string
  note: string | null
  mood: number | null
  energy: number | null
}

const put = (date: string, body: unknown) => call(`/api/journal/${date}`, { cookie, method: 'PUT', body })

describe('/api/journal', () => {
  it('requires a session (401)', async () => {
    expect((await call('/api/journal')).status).toBe(401)
    expect((await call('/api/journal/2026-12-11')).status).toBe(401)
    expect((await call('/api/journal/2026-12-11', { method: 'PUT', body: { mood: 3 } })).status).toBe(401)
  })

  it('PUT creates and updates an entry; GET returns it (null when missing)', async () => {
    expect(await (await call('/api/journal/2026-12-11', { cookie })).json()).toEqual({ entry: null })
    const created = await put('2026-12-11', { note: '  Dobry dzień ', mood: 4, energy: 3 })
    expect(created.status).toBe(200)
    expect(await created.json()).toEqual({ entry: { date: '2026-12-11', note: 'Dobry dzień', mood: 4, energy: 3 } })
    await put('2026-12-11', { note: 'Zmiana', mood: 2 })
    expect(await (await call('/api/journal/2026-12-11', { cookie })).json()).toEqual({
      entry: { date: '2026-12-11', note: 'Zmiana', mood: 2, energy: null },
    })
  })

  it('an empty entry deletes the row', async () => {
    await put('2026-12-11', { mood: 5 })
    const res = await put('2026-12-11', { note: '   ', mood: null, energy: null })
    expect(await res.json()).toEqual({ entry: null })
    expect(await (await call('/api/journal', { cookie })).json()).toEqual({ items: [], nextCursor: null })
  })

  it('validates mood/energy range, note length and date window (today-7 … today)', async () => {
    expect((await put('2026-12-11', { mood: 0 })).status).toBe(400)
    expect((await put('2026-12-11', { energy: 6 })).status).toBe(400)
    expect((await put('2026-12-11', { mood: 2.5 })).status).toBe(400)
    expect((await put('2026-12-11', { note: 'x'.repeat(2001) })).status).toBe(400)
    expect((await put('2026-12-04', { mood: 3 })).status).toBe(200) // dokładnie 7 dni wstecz
    expect((await put('2026-12-03', { mood: 3 })).status).toBe(400)
    expect((await put('2026-12-12', { mood: 3 })).status).toBe(400) // przyszłość
    expect((await put('2026-13-01', { mood: 3 })).status).toBe(400)
  })

  it('uses the Warsaw day for the edit window', async () => {
    vi.setSystemTime(new Date('2026-12-11T23:30:00Z')) // w Warszawie 12 grudnia
    expect((await put('2026-12-12', { mood: 3 })).status).toBe(200)
    expect((await put('2026-12-04', { mood: 3 })).status).toBe(400)
  })

  it('lists entries newest first with cursor pagination (30 per page)', async () => {
    const days = Array.from({ length: 35 }, (_, i) => addDays('2026-09-01', i)) // 2026-09-01 … 2026-10-05
    for (const day of days) await insertEntry(day)
    const first = (await (await call('/api/journal', { cookie })).json()) as { items: Entry[]; nextCursor: string | null }
    expect(first.items).toHaveLength(30)
    expect(first.items[0]?.date).toBe('2026-10-05')
    expect(first.nextCursor).toBe('2026-09-06')
    const second = (await (await call(`/api/journal?cursor=${first.nextCursor}`, { cookie })).json()) as { items: Entry[]; nextCursor: string | null }
    expect(second.items.map((e) => e.date)).toEqual(['2026-09-05', '2026-09-04', '2026-09-03', '2026-09-02', '2026-09-01'])
    expect(second.nextCursor).toBeNull()
    expect((await call('/api/journal?cursor=zle', { cookie })).status).toBe(400)
  })
})

async function insertEntry(date: string): Promise<void> {
  await env.DB.prepare('INSERT INTO journal (date, note, mood, energy, updated_at) VALUES (?, ?, 3, 3, ?)').bind(date, `n ${date}`, '2026-01-01T00:00:00.000Z').run()
}
