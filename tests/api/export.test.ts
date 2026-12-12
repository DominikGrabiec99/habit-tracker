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

      const res = await call('/api/export', { cookie })
      expect(res.status).toBe(200)
      expect(res.headers.get('content-disposition')).toBe('attachment; filename="habit-tracker-2026-12-11.json"')
      expect(res.headers.get('content-type')).toContain('application/json')
      const text = await res.text()
      const body = JSON.parse(text) as Record<string, unknown[]>
      expect(Object.keys(body)).toEqual(
        expect.arrayContaining(['habits', 'habitLogs', 'tasks', 'tags', 'taskTags', 'goals', 'dailyPlanItems', 'journal', 'weeklyReviews', 'projects', 'milestones', 'settings']),
      )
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
})
