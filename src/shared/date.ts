// Jedyny moduł przeliczeń dat (klient i serwer). Dzień = YYYY-MM-DD w Europe/Warsaw,
// znaczniki czasu = ISO UTC.

export const APP_TIME_ZONE = 'Europe/Warsaw'

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const longDayFormatter = new Intl.DateTimeFormat('pl-PL', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

/** Aktualny znacznik czasu jako ISO UTC. */
export function nowIso(now: Date = new Date()): string {
  return now.toISOString()
}

/** Przesuwa znacznik ISO o `days` dni (24 h, bez korekty DST — do wygasania sesji). */
export function addDaysIso(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * 86_400_000).toISOString()
}

/** Dzień (YYYY-MM-DD) w strefie Europe/Warsaw dla podanej chwili. */
export function todayInWarsaw(now: Date = new Date()): string {
  return dayFormatter.format(now)
}

/** Np. „czwartek, 11 grudnia” dla dnia YYYY-MM-DD. */
export function formatDayLongPl(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  if (!y || !m || !d) return day
  return longDayFormatter.format(new Date(Date.UTC(y, m - 1, d)))
}
