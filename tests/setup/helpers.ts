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
    env.DB.prepare('DELETE FROM daily_plan_items'),
    env.DB.prepare('DELETE FROM journal'),
    env.DB.prepare('DELETE FROM task_tags'),
    env.DB.prepare('DELETE FROM tasks'),
    env.DB.prepare('DELETE FROM goals'),
    env.DB.prepare('DELETE FROM tags'),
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

export interface CreatedTask {
  id: number
  title: string
  date: string | null
  status: 'todo' | 'done'
  tagIds: number[]
  [key: string]: unknown
}

/** Tworzy zadanie przez API. */
export async function createTask(cookie: string, body: Record<string, unknown> = {}): Promise<CreatedTask> {
  const res = await call('/api/tasks', { cookie, body: { title: 'Zadanie', ...body } })
  if (res.status !== 201) throw new Error(`createTask failed: ${res.status} ${await res.text()}`)
  return ((await res.json()) as { task: CreatedTask }).task
}

export async function createTag(cookie: string, name = 'dom', color = 'blue'): Promise<{ id: number; name: string; color: string }> {
  const res = await call('/api/tags', { cookie, body: { name, color } })
  if (res.status !== 201) throw new Error(`createTag failed: ${res.status} ${await res.text()}`)
  return ((await res.json()) as { tag: { id: number; name: string; color: string } }).tag
}

export interface SeedTask {
  title?: string
  date?: string | null
  status?: 'todo' | 'done'
  completedAt?: string | null
  parentId?: number | null
  priority?: 'normal' | 'high'
  startTime?: string | null
  sort?: number
}

/** Wstawia zadanie bezpośrednio do bazy (pomija walidację i logikę API). Zwraca id. */
export async function seedTask(task: SeedTask = {}): Promise<number> {
  const row = await env.DB.prepare(
    `INSERT INTO tasks (title, date, status, completed_at, parent_id, priority, start_time, sort, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z') RETURNING id`,
  )
    .bind(
      task.title ?? 'Zadanie',
      task.date ?? null,
      task.status ?? 'todo',
      task.completedAt ?? (task.status === 'done' ? '2026-12-11T09:00:00.000Z' : null),
      task.parentId ?? null,
      task.priority ?? 'normal',
      task.startTime ?? null,
      task.sort ?? 1,
    )
    .first<{ id: number }>()
  if (!row) throw new Error('seedTask failed')
  return row.id
}

export interface CreatedGoal {
  id: number
  title: string
  period: 'month' | 'week' | 'day'
  periodStart: string
  periodEnd: string
  parentId: number | null
  parentTitle: string | null
  source: 'manual' | 'habit' | 'tasks'
  status: 'todo' | 'done'
  value: number
  progress: number
  done: boolean
  measurable: boolean
  childCount: number
  taskCount: { total: number; done: number }
  [key: string]: unknown
}

/** Tworzy cel przez API (domyślnie cel tygodnia od 2026-12-07, ręczny, bez celu liczbowego). */
export async function createGoal(cookie: string, body: Record<string, unknown> = {}): Promise<CreatedGoal> {
  const res = await call('/api/goals', { cookie, body: { title: 'Cel', period: 'week', periodStart: '2026-12-07', ...body } })
  if (res.status !== 201) throw new Error(`createGoal failed: ${res.status} ${await res.text()}`)
  return ((await res.json()) as { goal: CreatedGoal }).goal
}

export async function getGoal(cookie: string, id: number): Promise<CreatedGoal> {
  const res = await call(`/api/goals/${id}`, { cookie })
  return ((await res.json()) as { goal: CreatedGoal }).goal
}
