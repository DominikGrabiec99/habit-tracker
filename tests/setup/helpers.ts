import { env } from 'cloudflare:workers'
import { app } from '@/server/app'
import type { Env } from '@/server/env'

export const TEST_SETUP_CODE = 'test-setup-code-123'
export const TEST_PASSWORD = 'correct horse battery staple'
const ORIGIN = 'https://habit.test'

export function testEnv(overrides: Partial<Env> = {}): Env {
  return { DB: env.DB, SETUP_CODE: TEST_SETUP_CODE, ...overrides }
}

export interface CallOptions {
  method?: string
  body?: unknown
  cookie?: string
  headers?: Record<string, string>
  env?: Partial<Env>
}

export function call(path: string, opts: CallOptions = {}): Promise<Response> {
  const headers: Record<string, string> = { origin: ORIGIN, ...opts.headers }
  const method = opts.method ?? (opts.body !== undefined ? 'POST' : 'GET')
  if (opts.body !== undefined) headers['content-type'] = 'application/json'
  if (opts.cookie) headers['cookie'] = opts.cookie
  return Promise.resolve(
    app.request(
      `${ORIGIN}${path}`,
      { method, headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined },
      testEnv(opts.env),
    ),
  )
}

export async function resetDb(): Promise<void> {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM settings'),
    env.DB.prepare('DELETE FROM sessions'),
    env.DB.prepare('DELETE FROM passkeys'),
    env.DB.prepare('DELETE FROM auth_challenges'),
    env.DB.prepare('DELETE FROM throttle'),
    env.DB.prepare('DELETE FROM habit_logs'),
    env.DB.prepare('DELETE FROM habits'),
  ])
}

/** Wyciąga wartość `ht_session=...` z nagłówka Set-Cookie. */
export function sessionCookieFrom(res: Response): string | null {
  const raw = res.headers.get('set-cookie')
  const match = raw?.match(/ht_session=([^;]*)/)
  return match && match[1] ? `ht_session=${match[1]}` : null
}

/** Zakłada konto i zwraca ciasteczko sesji. */
export async function setupAccount(password = TEST_PASSWORD): Promise<string> {
  const res = await call('/api/setup', { body: { setupCode: TEST_SETUP_CODE, password } })
  const cookie = sessionCookieFrom(res)
  if (res.status !== 201 || !cookie) throw new Error(`setup failed: ${res.status}`)
  return cookie
}

export const BOOL_HABIT = {
  type: 'bool',
  name: 'Czytanie',
  icon: 'book-open',
  color: 'green',
  schedule: { type: 'daily' },
} as const

export const WATER_HABIT = {
  type: 'quantity',
  name: 'Woda',
  icon: 'droplet',
  color: 'blue',
  schedule: { type: 'daily' },
  target: 2000,
  unit: 'ml',
  step: 250,
} as const

export interface CreatedHabit {
  id: number
  name: string
  type: 'bool' | 'quantity'
  startDate: string
  sort: number
  [key: string]: unknown
}

/** Tworzy nawyk przez API (domyślnie tak/nie, codziennie). */
export async function createHabit(cookie: string, overrides: Record<string, unknown> = {}): Promise<CreatedHabit> {
  const res = await call('/api/habits', { cookie, body: { ...BOOL_HABIT, ...overrides } })
  if (res.status !== 201) throw new Error(`createHabit failed: ${res.status} ${await res.text()}`)
  return ((await res.json()) as { habit: CreatedHabit }).habit
}

export function putLog(cookie: string, habitId: number, date: string, body: unknown): Promise<Response> {
  return call(`/api/habits/${habitId}/logs/${date}`, { method: 'PUT', cookie, body })
}

/** Ustawia `start_date` bezpośrednio w bazie (do testów historii dłuższej niż okno zapisu). */
export async function setStartDate(habitId: number, startDate: string): Promise<void> {
  await env.DB.prepare('UPDATE habits SET start_date = ? WHERE id = ?').bind(startDate, habitId).run()
}

/** Wstawia log bezpośrednio do bazy (pomija okno 7 dni). */
export async function seedLog(habitId: number, date: string, status: string, value = status === 'done' ? 1 : 0): Promise<void> {
  await env.DB.prepare('INSERT OR REPLACE INTO habit_logs (habit_id, date, value, status, updated_at) VALUES (?, ?, ?, ?, ?)')
    .bind(habitId, date, value, status, '2026-01-01T00:00:00.000Z')
    .run()
}
