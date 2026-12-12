import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { call, createTask, resetDb, seedTask, setupAccount } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T10:00:00Z'))
})
afterEach(() => vi.useRealTimers())

async function createLink(): Promise<{ url: string; token: string }> {
  const res = await call('/api/settings/ics', { method: 'POST', cookie })
  expect(res.status).toBe(200)
  const { url } = (await res.json()) as { url: string }
  return { url, token: new URL(url).searchParams.get('token') ?? '' }
}

const feed = (token?: string) => call(`/api/calendar.ics${token === undefined ? '' : `?token=${encodeURIComponent(token)}`}`)

describe('/api/settings/ics', () => {
  it('requires a session (401)', async () => {
    expect((await call('/api/settings/ics')).status).toBe(401)
    expect((await call('/api/settings/ics', { method: 'POST' })).status).toBe(401)
  })

  it('GET returns null before creation, POST creates a 43-char base64url token, GET returns the same link', async () => {
    expect(await (await call('/api/settings/ics', { cookie })).json()).toEqual({ url: null })
    const { url, token } = await createLink()
    expect(url).toBe(`https://habit.test/api/calendar.ics?token=${token}`)
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(await (await call('/api/settings/ics', { cookie })).json()).toEqual({ url })
  })

  it('rotation invalidates the old token', async () => {
    const first = await createLink()
    expect((await feed(first.token)).status).toBe(200)
    const second = await createLink()
    expect(second.token).not.toBe(first.token)
    expect((await feed(first.token)).status).toBe(404)
    expect((await feed(second.token)).status).toBe(200)
  })
})

describe('PUBLIC_ORIGIN in the ICS link', () => {
  it('builds the link from PUBLIC_ORIGIN instead of the request origin', async () => {
    const res = await call('/api/settings/ics', { method: 'POST', cookie, env: { PUBLIC_ORIGIN: 'https://app.example.com/' } })
    const { url } = (await res.json()) as { url: string }
    expect(url).toMatch(/^https:\/\/app\.example\.com\/api\/calendar\.ics\?token=/)
  })

  it('returns 500 when PUBLIC_ORIGIN is empty on a non-local host', async () => {
    const res = await call('/api/settings/ics', { method: 'POST', cookie, env: { PUBLIC_ORIGIN: '' } })
    expect(res.status).toBe(500)
  })
})

describe('GET /api/calendar.ics', () => {
  it('is public but answers 404 without a token, with a wrong token, and before any link exists', async () => {
    expect((await feed()).status).toBe(404)
    expect((await feed('abc')).status).toBe(404)
    const { token } = await createLink()
    expect((await feed()).status).toBe(404)
    expect((await feed(token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A'))).status).toBe(404)
    expect((await feed('')).status).toBe(404)
  })

  it('returns text/calendar with VTIMEZONE, timed events (TZID) and all-day events (VALUE=DATE), CRLF', async () => {
    const { token } = await createLink()
    const timed = await createTask(cookie, { title: 'Spotkanie', date: '2026-12-12', startTime: '09:30', durationMin: 45 })
    const noDuration = await createTask(cookie, { title: 'Bez czasu', date: '2026-12-12', startTime: '23:45' })
    const allDay = await createTask(cookie, { title: 'Cały dzień', date: '2026-12-31' })
    const res = await feed(token)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/calendar; charset=utf-8')
    const text = await res.text()
    expect(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true)
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(text).not.toMatch(/[^\r]\n/)
    expect(text).toContain('BEGIN:VTIMEZONE\r\nTZID:Europe/Warsaw')
    expect(text).toContain(`UID:task-${timed.id}@habit-tracker`)
    expect(text).toContain('DTSTART;TZID=Europe/Warsaw:20261212T093000\r\nDTEND;TZID=Europe/Warsaw:20261212T101500')
    // domyślnie 30 min, przejście przez północ
    expect(text).toContain(`UID:task-${noDuration.id}@habit-tracker`)
    expect(text).toContain('DTSTART;TZID=Europe/Warsaw:20261212T234500\r\nDTEND;TZID=Europe/Warsaw:20261213T001500')
    expect(text).toContain(`UID:task-${allDay.id}@habit-tracker`)
    expect(text).toContain('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101')
  })

  it('escapes commas, semicolons, backslashes and newlines, and folds lines at 75 octets (UTF-8 safe)', async () => {
    const { token } = await createLink()
    await createTask(cookie, { title: 'A, B; C\\D', date: '2026-12-12', notes: 'linia 1\nlinia 2' })
    await createTask(cookie, { title: 'Zażółć gęślą jaźń '.repeat(8), date: '2026-12-13' })
    const text = await (await feed(token)).text()
    expect(text).toContain('SUMMARY:A\\, B\\; C\\\\D\r\n')
    expect(text).toContain('DESCRIPTION:linia 1\\nlinia 2\r\n')
    const encoder = new TextEncoder()
    for (const line of text.split('\r\n')) expect(encoder.encode(line).length).toBeLessThanOrEqual(75)
    const title = 'Zażółć gęślą jaźń '.repeat(8).trim()
    const unfolded = text.replace(/\r\n /g, '')
    expect(unfolded).toContain(`SUMMARY:${title}`)
  })

  it('covers today-30 … today+180 only, skips subtasks and undated tasks, marks done tasks', async () => {
    const { token } = await createLink()
    const ids = {
      first: await seedTask({ title: 'Granica start', date: '2026-11-11' }),
      before: await seedTask({ title: 'Za wcześnie', date: '2026-11-10' }),
      last: await seedTask({ title: 'Granica koniec', date: '2027-06-09' }),
      after: await seedTask({ title: 'Za późno', date: '2027-06-10' }),
      undated: await seedTask({ title: 'Bez daty', date: null }),
      done: await seedTask({ title: 'Gotowe', date: '2026-12-11', status: 'done' }),
    }
    await seedTask({ title: 'Podzadanie', date: '2026-12-11', parentId: ids.done })
    const text = await (await feed(token)).text()
    for (const id of [ids.first, ids.last, ids.done]) expect(text).toContain(`UID:task-${id}@`)
    for (const id of [ids.before, ids.after, ids.undated]) expect(text).not.toContain(`UID:task-${id}@`)
    expect(text).not.toContain('Podzadanie')
    expect(text).toContain('SUMMARY:✓ Gotowe')
  })

  it('keeps local wall-clock times across DST changes (TZID + VTIMEZONE rules)', async () => {
    vi.setSystemTime(new Date('2027-03-20T10:00:00Z'))
    const { token } = await createLink()
    await createTask(cookie, { title: 'Przed zmianą', date: '2027-03-27', startTime: '10:00', durationMin: 60 })
    await createTask(cookie, { title: 'Po zmianie', date: '2027-03-28', startTime: '10:00', durationMin: 60 })
    const text = await (await feed(token)).text()
    expect(text).toContain('DTSTART;TZID=Europe/Warsaw:20270327T100000')
    expect(text).toContain('DTSTART;TZID=Europe/Warsaw:20270328T100000')
    expect(text).toContain('RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU')
    expect(text).toContain('RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU')
    expect(text).toContain('TZOFFSETFROM:+0100\r\nTZOFFSETTO:+0200')
  })

  it('caps the feed at 1000 events', async () => {
    const { token } = await createLink()
    const stmts = []
    const { env } = await import('cloudflare:workers')
    for (let i = 0; i < 1005; i++) {
      stmts.push(
        env.DB.prepare(
          `INSERT INTO tasks (title, date, status, sort, created_at, updated_at) VALUES ('T', '2026-12-20', 'todo', 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
        ),
      )
    }
    await env.DB.batch(stmts)
    const text = await (await feed(token)).text()
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(1000)
  })
})
