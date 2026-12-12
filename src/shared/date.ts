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

const MS_PER_DAY = 86_400_000
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/
/** Poniedziałek 2000-01-03 = dzień numer 0 (SQL: julianday(date) - 2451546.5). */
const DAY_EPOCH_MS = Date.UTC(2000, 0, 3)

function dayToUtcMs(day: string): number {
  const match = DAY_RE.exec(day)
  if (!match) throw new Error(`Invalid day: ${day}`)
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

function utcMsToDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

/** Czy to prawdziwa data kalendarzowa w formacie YYYY-MM-DD (np. odrzuca 2026-02-30). */
export function isValidDay(day: string): boolean {
  if (!DAY_RE.test(day)) return false
  return utcMsToDay(dayToUtcMs(day)) === day
}

/** Przesuwa dzień kalendarzowy o `days` dni (bez udziału stref czasowych — DST nie ma znaczenia). */
export function addDays(day: string, days: number): string {
  return utcMsToDay(dayToUtcMs(day) + days * MS_PER_DAY)
}

/** Dzień tygodnia: 0 = poniedziałek ... 6 = niedziela. */
export function weekdayIndex(day: string): number {
  return (new Date(dayToUtcMs(day)).getUTCDay() + 6) % 7
}

/** Poniedziałek tygodnia, w którym leży `day`. */
export function startOfWeek(day: string): string {
  return addDays(day, -weekdayIndex(day))
}

/** Liczba dni od 2000-01-03 (poniedziałek); tydzień = floor(n / 7), dzień tygodnia = n % 7. */
export function dayNumber(day: string): number {
  return Math.round((dayToUtcMs(day) - DAY_EPOCH_MS) / MS_PER_DAY)
}

/** Różnica w dniach `to - from`. */
export function diffDays(from: string, to: string): number {
  return Math.round((dayToUtcMs(to) - dayToUtcMs(from)) / MS_PER_DAY)
}

export function capitalizeFirst(text: string): string {
  return text.charAt(0).toLocaleUpperCase('pl-PL') + text.slice(1)
}

/** ISO UTC początku doby `day` (00:00 Europe/Warsaw) — uwzględnia zmianę czasu. */
export function warsawDayStartUtc(day: string): string {
  const midnightUtc = dayToUtcMs(day)
  for (const offsetHours of [1, 2, 0, 3]) {
    const start = midnightUtc - offsetHours * 3_600_000
    if (dayFormatter.format(new Date(start)) === day && dayFormatter.format(new Date(start - 1)) !== day) {
      return new Date(start).toISOString()
    }
  }
  return new Date(midnightUtc - 3_600_000).toISOString()
}

/** Liczba dni w miesiącu (`month` 1–12). */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Godzina „HH:MM” w strefie Europe/Warsaw dla podanej chwili. */
export function nowTimeInWarsaw(now: Date = new Date()): string {
  return timeFormatter.format(now)
}

function lastSundayOf(year: number, month: '03' | '10'): string {
  const lastDay = `${String(year).padStart(4, '0')}-${month}-31`
  return addDays(lastDay, -((weekdayIndex(lastDay) + 1) % 7))
}

/** Czas letni w Europe/Warsaw: [start, end) jako ISO UTC (ostatnia niedziela marca / października, 01:00 UTC). */
export function warsawDstWindow(year: number): { start: string; end: string } {
  return { start: `${lastSundayOf(year, '03')}T01:00:00.000Z`, end: `${lastSundayOf(year, '10')}T01:00:00.000Z` }
}
