export interface Env {
  DB: D1Database
  /** Secret: kod jednorazowej konfiguracji konta (wrangler secret / .dev.vars). */
  SETUP_CODE?: string
  /**
   * Publiczny origin aplikacji (`[vars]`), np. `https://habit.example.com`. Źródło `rpID`/origin WebAuthn
   * i linku `.ics`. Pusty = fallback na URL żądania, tylko dla localhost.
   */
  PUBLIC_ORIGIN?: string
  /** Klucz VAPID (publiczny, base64url, `[vars]`). Pusty = powiadomienia wyłączone. */
  VAPID_PUBLIC_KEY?: string
  /** Secret: klucz prywatny VAPID (base64url `d` z JWK). */
  VAPID_PRIVATE_KEY?: string
  /** Secret: `mailto:` albo `https:` kontaktu do usługi push. */
  VAPID_SUBJECT?: string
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
