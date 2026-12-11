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
