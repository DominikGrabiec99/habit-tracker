export interface Env {
  DB: D1Database
  ASSETS?: Fetcher
  /** Secret: kod jednorazowej konfiguracji konta (wrangler secret / .dev.vars). */
  SETUP_CODE?: string
}

export interface SessionInfo {
  id: string
  deviceName: string | null
  createdAt: string
}

export interface Variables {
  session: SessionInfo
}

/** Typ środowiska Hono dla całej aplikacji. */
export interface AppEnv {
  Bindings: Env
  Variables: Variables
}
