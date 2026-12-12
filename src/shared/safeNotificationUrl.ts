export const DEFAULT_NOTIFICATION_URL = '/today'

/**
 * Zwraca bezpieczny adres (ścieżka + query + hash) dla kliknięcia w powiadomienie.
 * Przyjmuje wyłącznie ścieżki względne tego samego originu; wszystko inne (`//host`, `/\host`,
 * `https://…`, `javascript:`) zamienia na `/today`.
 */
export function safeNotificationUrl(raw: unknown, origin: string): string {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return DEFAULT_NOTIFICATION_URL
  try {
    const u = new URL(raw, origin)
    if (u.origin !== new URL(origin).origin) return DEFAULT_NOTIFICATION_URL
    const out = `${u.pathname}${u.search}${u.hash}`
    // Normalizacja usuwa dot-segmenty, więc np. `/.//evil.com` daje `//evil.com` — sprawdź wynik ponownie.
    if (!out.startsWith('/') || out.startsWith('//') || out.startsWith('/\\')) return DEFAULT_NOTIFICATION_URL
    return out
  } catch {
    return DEFAULT_NOTIFICATION_URL
  }
}
