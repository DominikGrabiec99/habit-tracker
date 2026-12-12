import { env } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runScheduled } from '@/server/cron'
import { inWindow, windowFor } from '@/server/cron/window'
import type { Env } from '@/server/env'
import { DEFAULT_NOTIFICATION_SETTINGS, NOTIFICATION_SETTINGS_KEY, type NotificationSettings } from '@/shared/notifications'
import {
  createHabit,
  decryptPush,
  insertSubscription,
  makeSubscriber,
  makeVapid,
  resetDb,
  seedLog,
  seedTask,
  setupAccount,
  testEnv,
  type TestSubscriber,
} from '../setup/helpers'

const utc = (iso: string) => new Date(`${iso}Z`)

describe('windowFor (czas Warszawy, DST)', () => {
  const win = (iso: string) => {
    const w = windowFor(utc(iso))
    return `${w.day} ${w.from}-${w.to}`
  }

  it('liczy 15-minutowe okna zimą (UTC+1) i latem (UTC+2)', () => {
    expect(win('2026-12-11T06:30:10')).toBe('2026-12-11 07:30-07:45')
    expect(win('2026-12-11T06:44:59')).toBe('2026-12-11 07:30-07:45')
    expect(win('2026-12-11T06:45:00')).toBe('2026-12-11 07:45-08:00')
    expect(win('2026-07-01T05:30:00')).toBe('2026-07-01 07:30-07:45')
  })

  it('ostatnie okno doby kończy się o 24:00, a północ czasu lokalnego zmienia dzień', () => {
    expect(win('2026-12-11T22:50:00')).toBe('2026-12-11 23:45-24:00')
    expect(win('2026-12-11T23:00:00')).toBe('2026-12-12 00:00-00:15')
  })

  it('wiosenna zmiana czasu 29.03.2026 (01:00 UTC: 02:00 → 03:00)', () => {
    expect(win('2026-03-29T00:30:00')).toBe('2026-03-29 01:30-01:45') // jeszcze CET
    expect(win('2026-03-29T01:00:00')).toBe('2026-03-29 03:00-03:15') // 02:xx nie istnieje
    expect(win('2026-03-28T06:30:00')).toBe('2026-03-28 07:30-07:45') // CET
    expect(win('2026-03-29T05:30:00')).toBe('2026-03-29 07:30-07:45') // CEST
    expect(win('2026-03-29T06:30:00')).toBe('2026-03-29 08:30-08:45')
  })

  it('jesienna zmiana czasu 25.10.2026 (01:00 UTC: 03:00 → 02:00)', () => {
    expect(win('2026-10-25T00:45:00')).toBe('2026-10-25 02:45-03:00') // CEST
    expect(win('2026-10-25T01:00:00')).toBe('2026-10-25 02:00-02:15') // CET, godzina 02:xx drugi raz
    expect(win('2026-10-24T05:30:00')).toBe('2026-10-24 07:30-07:45') // CEST
    expect(win('2026-10-25T06:30:00')).toBe('2026-10-25 07:30-07:45') // CET
    expect(win('2026-10-25T05:30:00')).toBe('2026-10-25 06:30-06:45')
  })

  it('inWindow: początek włącznie, koniec wyłącznie', () => {
    const w = windowFor(utc('2026-12-11T06:30:00'))
    expect(inWindow('07:30', w)).toBe(true)
    expect(inWindow('07:44', w)).toBe(true)
    expect(inWindow('07:45', w)).toBe(false)
    expect(inWindow('07:29', w)).toBe(false)
  })
})

describe('runScheduled', () => {
  let cookie: string
  let sub: TestSubscriber
  let cfg: Env
  let fetchMock: ReturnType<typeof vi.fn>
  const ENDPOINT = 'https://fcm.googleapis.com/send/one'

  /** Treści wysłanych powiadomień (odszyfrowane kluczem odbiorcy). */
  async function sentPayloads(): Promise<{ title: string; body: string; url: string }[]> {
    const out = []
    for (const call of fetchMock.mock.calls) {
      const init = call[1] as { body: Uint8Array }
      out.push(JSON.parse(await decryptPush(init.body, sub)))
    }
    return out
  }
  const setSettings = (value: NotificationSettings) =>
    env.DB.prepare('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)')
      .bind(NOTIFICATION_SETTINGS_KEY, JSON.stringify(value), '2026-12-01T00:00:00.000Z')
      .run()
  const run = (iso: string) => runScheduled(cfg, utc(iso))
  const quiet = { ...DEFAULT_NOTIFICATION_SETTINGS, morning: { enabled: false, time: '07:30' }, evening: { enabled: false, time: '21:00' }, weekly: { enabled: false, time: '19:00' } }

  beforeEach(async () => {
    await resetDb()
    cookie = await setupAccount()
    sub = await makeSubscriber()
    cfg = testEnv((await makeVapid()).env)
    await insertSubscription(ENDPOINT, sub)
    fetchMock = vi.fn(async (..._args: unknown[]) => new Response(null, { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('nic nie robi bez konfiguracji VAPID ani bez subskrypcji', async () => {
    await runScheduled(testEnv(), utc('2026-12-11T06:30:00'))
    expect(fetchMock).not.toHaveBeenCalled()
    await env.DB.prepare('DELETE FROM push_subscriptions').run()
    await run('2026-12-11T06:30:00')
    expect(fetchMock).not.toHaveBeenCalled()
    expect((await env.DB.prepare('SELECT count(*) AS n FROM push_log').first<{ n: number }>())?.n).toBe(0)
  })

  it('sprząta wygasłe wpisy throttle w pierwszym oknie doby (także bez VAPID)', async () => {
    const insert = (key: string, windowStart: number, lockedUntil: number) =>
      env.DB.prepare('INSERT INTO throttle (key, failures, window_start, locked_until) VALUES (?, 1, ?, ?)').bind(key, windowStart, lockedUntil).run()
    const now = utc('2026-12-11T23:00:00').getTime() // 00:00 w Warszawie
    await insert('login:old', now - 3_600_000, 0)
    await insert('login:locked', now - 3_600_000, now + 60_000)
    await insert('login:fresh', now - 1000, 0)
    await runScheduled(testEnv(), utc('2026-12-11T10:00:00')) // nie pierwsze okno — bez sprzątania
    expect((await env.DB.prepare('SELECT count(*) AS n FROM throttle').first<{ n: number }>())?.n).toBe(3)
    await runScheduled(testEnv(), utc('2026-12-11T23:00:00'))
    const keys = (await env.DB.prepare('SELECT key FROM throttle ORDER BY key').all<{ key: string }>()).results.map((r) => r.key)
    expect(keys).toEqual(['login:fresh', 'login:locked'])
  })

  describe('poranny plan, wieczorne podsumowanie, niedzielny przegląd', () => {
    it('poranny plan o 07:30 (okno 07:30–07:45) z liczbą zadań na dziś', async () => {
      await seedTask({ date: '2026-12-11' })
      await seedTask({ date: '2026-12-11' })
      await seedTask({ date: '2026-12-11', status: 'done' })
      await seedTask({ date: '2026-12-12' })
      await setSettings({ ...DEFAULT_NOTIFICATION_SETTINGS, morning: { enabled: true, time: '07:40' } })
      await run('2026-12-11T06:30:00')
      expect(await sentPayloads()).toEqual([{ title: 'Habit Tracker', body: 'Zaplanuj dzień — 2 zadania na dziś', url: '/today', tag: 'morning' }])
    })

    it('poranny plan nie leci poza oknem ani gdy wyłączony', async () => {
      await run('2026-12-11T06:15:00')
      await run('2026-12-11T06:45:00')
      expect(fetchMock).not.toHaveBeenCalled()
      await setSettings({ ...DEFAULT_NOTIFICATION_SETTINGS, morning: { enabled: false, time: '07:30' } })
      await run('2026-12-11T06:30:00')
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('wieczorne podsumowanie o 21:00 otwiera arkusz (?summary=1)', async () => {
      await run('2026-12-11T20:00:00')
      expect(await sentPayloads()).toMatchObject([{ body: 'Podsumuj dzień', url: '/today?summary=1' }])
    })

    it('niedzielny przegląd o 19:00 tylko w niedzielę', async () => {
      await run('2026-12-12T18:00:00') // sobota
      expect(fetchMock).not.toHaveBeenCalled()
      await run('2026-12-13T18:00:00') // niedziela
      expect(await sentPayloads()).toMatchObject([{ body: 'Czas na przegląd tygodnia', url: '/review' }])
    })

    it('DST: 07:30 czasu lokalnego jest o 05:30 UTC latem i 06:30 UTC zimą', async () => {
      await run('2026-03-29T06:30:00') // 08:30 CEST — po czasie
      await run('2026-10-25T05:30:00') // 06:30 CET — przed czasem
      expect(fetchMock).not.toHaveBeenCalled()
      await run('2026-03-29T05:30:00') // 07:30 CEST
      await run('2026-10-25T06:30:00') // 07:30 CET
      await run('2026-10-24T05:30:00') // 07:30 CEST (dzień przed zmianą)
      expect(fetchMock).toHaveBeenCalledTimes(3)
    })

    it('idempotencja: ponowne uruchomienie w tym samym oknie nie wysyła drugi raz', async () => {
      await run('2026-12-11T20:00:10')
      await run('2026-12-11T20:07:00')
      await run('2026-12-11T20:14:59')
      expect(fetchMock).toHaveBeenCalledTimes(1)
      await run('2026-12-12T20:00:00') // kolejny dzień — znów wysyła
      expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it('sprząta wpisy push_log starsze niż 7 dni w pierwszym oknie doby', async () => {
      await env.DB.prepare("INSERT INTO push_log (type, date, habit_id, sent_at) VALUES ('morning', '2026-12-01', 0, 'x'), ('morning', '2026-12-10', 0, 'x')").run()
      await run('2026-12-10T23:00:00') // 00:00 CET 11.12
      const dates = (await env.DB.prepare('SELECT date FROM push_log').all<{ date: string }>()).results.map((r) => r.date)
      expect(dates).toEqual(['2026-12-10'])
    })
  })

  describe('przypomnienia nawyków', () => {
    beforeEach(() => setSettings(quiet))

    it('wysyła „{nazwa} — czas na nawyk” dla nawyku z reminderTime w oknie, należnego i bez wpisu', async () => {
      await createHabit(cookie, { name: 'Czytanie', reminderTime: '08:05' })
      await createHabit(cookie, { name: 'Woda', reminderTime: '09:00' })
      await run('2026-12-11T07:00:00') // 08:00 CET → okno 08:00–08:15
      expect(await sentPayloads()).toEqual([{ title: 'Habit Tracker', body: 'Czytanie — czas na nawyk', url: '/today', tag: expect.stringMatching(/^habit-/) }])
    })

    it('pomija nawyk z dzisiejszym wpisem (dowolny status), zarchiwizowany i wyłączony przełącznik', async () => {
      const done = await createHabit(cookie, { name: 'Zrobione', reminderTime: '08:00' })
      const skipped = await createHabit(cookie, { name: 'Pominięte', reminderTime: '08:00' })
      const archived = await createHabit(cookie, { name: 'Archiwalne', reminderTime: '08:00' })
      await createHabit(cookie, { name: 'Do zrobienia', reminderTime: '08:10' })
      await seedLog(done.id, '2026-12-11', 'done')
      await seedLog(skipped.id, '2026-12-11', 'skipped')
      await env.DB.prepare('UPDATE habits SET archived_at = ? WHERE id = ?').bind('2026-12-10T00:00:00.000Z', archived.id).run()
      await run('2026-12-11T07:00:00')
      expect((await sentPayloads()).map((p) => p.body)).toEqual(['Do zrobienia — czas na nawyk'])

      await resetDbKeepSetup()
      await setSettings({ ...quiet, habits: { enabled: false } })
      await createHabit(cookie, { name: 'Wyłączone', reminderTime: '08:00' })
      fetchMock.mockClear()
      await run('2026-12-11T07:00:00')
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('pomija nawyk nienależny dziś (harmonogram dni i per_week zrealizowany)', async () => {
      // 2026-12-11 to piątek (indeks 4).
      await createHabit(cookie, { name: 'Weekend', reminderTime: '08:00', schedule: { type: 'weekdays', days: [5, 6] } })
      await createHabit(cookie, { name: 'Piątek', reminderTime: '08:00', schedule: { type: 'weekdays', days: [4] } })
      const weekly = await createHabit(cookie, { name: 'Raz w tygodniu', reminderTime: '08:00', schedule: { type: 'per_week', times: 1 } })
      const weekly2 = await createHabit(cookie, { name: 'Dwa razy', reminderTime: '08:00', schedule: { type: 'per_week', times: 2 } })
      await seedLog(weekly.id, '2026-12-08', 'done') // cel tygodnia osiągnięty
      await seedLog(weekly2.id, '2026-12-08', 'done') // jeszcze brakuje jednego
      await run('2026-12-11T07:00:00')
      expect((await sentPayloads()).map((p) => p.body).sort()).toEqual(['Dwa razy — czas na nawyk', 'Piątek — czas na nawyk'])
    })

    it('jest idempotentne w obrębie okna', async () => {
      await createHabit(cookie, { name: 'Czytanie', reminderTime: '08:05' })
      await run('2026-12-11T07:00:00')
      await run('2026-12-11T07:10:00')
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('DST: przypomnienie 08:00 działa o 06:00 UTC latem', async () => {
      await createHabit(cookie, { name: 'Czytanie', reminderTime: '08:00' })
      await run('2026-07-01T07:00:00') // 09:00 CEST — nie
      expect(fetchMock).not.toHaveBeenCalled()
      await run('2026-07-01T06:00:00') // 08:00 CEST
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })
  })

  describe('subskrypcje', () => {
    it('usuwa subskrypcję po 410 i kontynuuje wysyłkę na pozostałe urządzenia', async () => {
      const other = await makeSubscriber()
      await env.DB.prepare('UPDATE push_subscriptions SET created_at = ?').bind('2026-12-01T00:00:00.000Z').run()
      await insertSubscription('https://fcm.googleapis.com/send/two', other)
      await env.DB.prepare("UPDATE push_subscriptions SET created_at = '2026-12-02T00:00:00.000Z' WHERE endpoint LIKE '%two'").run()
      fetchMock.mockImplementation(async (url: unknown) => new Response(null, { status: String(url).endsWith('/one') ? 410 : 201 }))
      await run('2026-12-11T20:00:00')
      const left = (await env.DB.prepare('SELECT endpoint FROM push_subscriptions').all<{ endpoint: string }>()).results.map((r) => r.endpoint)
      expect(left).toEqual(['https://fcm.googleapis.com/send/two'])
      expect(fetchMock).toHaveBeenCalledTimes(2)
    })
  })

  async function resetDbKeepSetup() {
    await env.DB.batch([env.DB.prepare('DELETE FROM habit_logs'), env.DB.prepare('DELETE FROM habits'), env.DB.prepare('DELETE FROM push_log')])
  }
})
