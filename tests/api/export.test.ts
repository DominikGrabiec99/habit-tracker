import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { call, createHabit, createTask, resetDb, setupAccount } from '../setup/helpers'

let cookie: string

beforeEach(async () => {
  await resetDb()
  cookie = await setupAccount()
})

describe('GET /api/export', () => {
  it('requires a session', async () => {
    expect((await call('/api/export')).status).toBe(401)
  })

  it('returns a JSON attachment with domain data and no secrets', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-11T10:00:00Z'))
    try {
      await createHabit(cookie, { name: 'Czytanie' })
      const project = (await (await call('/api/projects', { cookie, body: { name: 'Remont' } })).json()) as { project: { id: number } }
      await call(`/api/projects/${project.project.id}/milestones`, { cookie, body: { title: 'Etap 1' } })
      await createTask(cookie, { title: 'Zadanie eksportowe', projectId: project.project.id })
      // Sekrety w settings: hash hasła i user handle istnieją po konfiguracji; dodajemy token .ics i push.
      await call('/api/settings/ics', { method: 'POST', cookie })
      const icsToken = (await env.DB.prepare("SELECT value FROM settings WHERE key = 'ics_token'").first<{ value: string }>())?.value ?? ''
      const passwordHash = (await env.DB.prepare("SELECT value FROM settings WHERE key = 'password_hash'").first<{ value: string }>())?.value ?? ''
      await env.DB.prepare('INSERT INTO push_subscriptions (endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?)')
        .bind('https://push.example/secret-endpoint', 'p256dh-secret', 'auth-secret', '2026-12-01T00:00:00.000Z')
        .run()
      const sessionId = (await env.DB.prepare('SELECT id FROM sessions LIMIT 1').first<{ id: string }>())?.id ?? ''
      expect(icsToken.length).toBeGreaterThan(10)
      expect(passwordHash.length).toBeGreaterThan(10)

      const res = await call('/api/export?part=core', { cookie })
      expect(res.status).toBe(200)
      expect(res.headers.get('cache-control')).toBe('no-store')
      const logs = await call('/api/export?part=habitLogs', { cookie })
      const text = (await res.text()) + (await logs.text())
      const body = JSON.parse(await (await call('/api/export?part=core', { cookie })).text()) as Record<string, unknown[]>
      expect(Object.keys(body)).toEqual(
        expect.arrayContaining(['habits', 'tasks', 'tags', 'taskTags', 'goals', 'dailyPlanItems', 'journal', 'weeklyReviews', 'projects', 'milestones', 'settings']),
      )
      expect(body['habitLogs']).toBeUndefined()
      expect(body['habits']).toHaveLength(1)
      expect(body['projects']).toHaveLength(1)
      expect(body['milestones']).toHaveLength(1)
      expect(body['tasks']).toHaveLength(1)

      for (const secret of [icsToken, passwordHash, 'p256dh-secret', 'auth-secret', 'secret-endpoint', sessionId, 'password_hash', 'webauthn_user_id', 'ics_token', cookie.split('=')[1] ?? 'x']) {
        expect(text, secret).not.toContain(secret)
      }
      expect(body['settings']).toEqual({ notifications: expect.any(Object) })
    } finally {
      vi.useRealTimers()
    }
  })

  it('rejects a missing or invalid part with 400', async () => {
    expect((await call('/api/export', { cookie })).status).toBe(400)
    expect((await call('/api/export?part=nope', { cookie })).status).toBe(400)
    expect((await call('/api/export?part=habitLogs&after=abc', { cookie })).status).toBe(400)
  })

  it('pages habit logs with a keyset cursor, without gaps or duplicates', async () => {
    const a = await createHabit(cookie, { name: 'A' })
    const b = await createHabit(cookie, { name: 'B' })
    const stmts = []
    for (const id of [a.id, b.id]) {
      for (let d = 1; d <= 12; d++) {
        stmts.push(env.DB.prepare("INSERT INTO habit_logs (habit_id, date, status, value, updated_at) VALUES (?, ?, 'done', 1, '2026-01-01T00:00:00.000Z')").bind(id, `2026-01-${String(d).padStart(2, '0')}`))
      }
    }
    await env.DB.batch(stmts)
    const seen: string[] = []
    let after: string | null = null
    let pages = 0
    do {
      const res = await call(`/api/export?part=habitLogs${after ? `&after=${after}` : ''}`, { cookie })
      expect(res.status).toBe(200)
      const page = (await res.json()) as { items: { habitId: number; date: string }[]; next: string | null }
      for (const i of page.items) seen.push(`${i.habitId}:${i.date}`)
      after = page.next
      pages++
    } while (after && pages < 10)
    expect(seen).toHaveLength(24)
    expect(new Set(seen).size).toBe(24)
    expect(seen).toEqual([...seen].sort((x, y) => Number(x.split(':')[0]) - Number(y.split(':')[0]) || x.localeCompare(y)))
    expect(pages).toBe(1) // 24 wpisy mieszczą się w jednej porcji (5000)
    const after12 = (await (await call(`/api/export?part=habitLogs&after=${a.id}:2026-01-12`, { cookie })).json()) as { items: unknown[]; next: null }
    expect(after12.items).toHaveLength(12)
    expect(after12.next).toBeNull()
  })
})
