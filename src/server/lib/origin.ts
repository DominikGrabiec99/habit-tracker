import type { Context } from 'hono'
import { ERROR_CODES } from '@/shared/api-error'
import type { AppEnv } from '../env'
import { AppError } from '../middleware/errors'

export function isLocalHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'
}

/**
 * Publiczny origin aplikacji: `PUBLIC_ORIGIN` z `[vars]` w `wrangler.toml` (produkcja).
 * Gdy pusty, fallback na origin żądania — wyłącznie dla localhost; na innym hoście to błąd konfiguracji
 * (nie ufamy nagłówkowi Host przy budowaniu linków `.ics` ani przy WebAuthn).
 */
export function publicOrigin(c: Context<AppEnv>): string {
  const configured = c.env.PUBLIC_ORIGIN?.trim()
  const misconfigured = () =>
    new AppError(500, ERROR_CODES.INTERNAL, 'Serwer nie jest poprawnie skonfigurowany (PUBLIC_ORIGIN).')
  if (configured) {
    try {
      const url = new URL(configured)
      if (url.protocol !== 'https:' && !isLocalHostname(url.hostname)) throw misconfigured()
      return url.origin
    } catch (e) {
      throw e instanceof AppError ? e : misconfigured()
    }
  }
  const url = new URL(c.req.url)
  if (isLocalHostname(url.hostname)) return url.origin
  throw misconfigured()
}
