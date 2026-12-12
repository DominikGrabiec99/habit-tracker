import type { Context } from 'hono'

/**
 * Adres klienta z `CF-Connecting-IP` (ustawia Cloudflare; nie da się go podrobić z zewnątrz).
 * Lokalnie (brak nagłówka) wszyscy dzielą klucz `local`.
 */
export function clientIp(c: Context): string {
  const raw = c.req.header('cf-connecting-ip')?.trim()
  return raw ? raw.slice(0, 64) : 'local'
}
