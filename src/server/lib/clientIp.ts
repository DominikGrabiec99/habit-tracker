import type { Context } from 'hono'
import { ERROR_CODES } from '@/shared/api-error'
import { AppError } from '../middleware/errors'

/** Rozwija IPv6 (z `::`) do 8 grup; `null`, gdy to nie jest IPv6. */
function expandIpv6(ip: string): string[] | null {
  if (!ip.includes(':')) return null
  const [head = '', tail, ...rest] = ip.split('::')
  if (rest.length > 0) return null
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  // Zapis z końcówką IPv4 (::ffff:1.2.3.4) zostaje poza normalizacją.
  if ([...left, ...right].some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null
  if (tail === undefined) return left.length === 8 ? left : null
  const missing = 8 - left.length - right.length
  if (missing < 1) return null
  return [...left, ...Array<string>(missing).fill('0'), ...right]
}

/** Klucz limitu: IPv4 bez zmian, IPv6 sprowadzony do prefiksu /64 (jedna sieć klienta = jeden licznik). */
export function throttleAddress(ip: string): string {
  const groups = expandIpv6(ip)
  if (!groups) return ip
  return `${groups
    .slice(0, 4)
    .map((g) => g.toLowerCase().padStart(4, '0'))
    .join(':')}::/64`
}

/**
 * Adres klienta z `CF-Connecting-IP` (ustawia Cloudflare; nie da się go podrobić z zewnątrz),
 * IPv6 jako prefiks /64. Lokalnie (brak nagłówka) wszyscy dzielą klucz `local`;
 * na produkcji (`PUBLIC_ORIGIN` na https) brak nagłówka oznacza żądanie z pominięciem Cloudflare — odrzucamy.
 */
export function clientIp(c: Context): string {
  const raw = c.req.header('cf-connecting-ip')?.trim()
  if (raw) return throttleAddress(raw.slice(0, 64))
  const origin = (c.env as { PUBLIC_ORIGIN?: string } | undefined)?.PUBLIC_ORIGIN
  if (origin?.startsWith('https://')) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Nie udało się ustalić adresu klienta. Połącz się przez właściwy adres aplikacji.')
  }
  return 'local'
}
