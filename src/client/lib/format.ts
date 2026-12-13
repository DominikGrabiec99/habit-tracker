// Wspólne formattery pl-PL (liczby, miesiące, dni tygodnia). Dni to `YYYY-MM-DD`, liczone w UTC (bez przesunięć strefy).

/** Jedyny zestaw skrótów dni tygodnia (poniedziałek = 0). */
export const WEEKDAY_SHORT = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'] as const

const monthLongFormat = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', month: 'long' })
const monthShortFormat = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', month: 'short' })
const dayMonthFormat = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', day: 'numeric', month: 'long' })
const weekdayLongFormat = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', weekday: 'long' })

/** `YYYY-MM-DD` → `Date` o północy UTC. */
function utcDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1))
}

/** „grudzień” */
export const formatMonthLong = (day: string): string => monthLongFormat.format(utcDate(day))
/** „gru” (bez kropki) */
export const formatMonthShort = (day: string): string => monthShortFormat.format(utcDate(day)).replace('.', '')
/** „7 grudnia” */
export const formatDayMonth = (day: string): string => dayMonthFormat.format(utcDate(day))
/** „piątek” */
export const formatWeekdayLong = (day: string): string => weekdayLongFormat.format(utcDate(day))

const numberFormats = new Map<string, Intl.NumberFormat>()

/** Liczba po polsku (przecinek dziesiętny); domyślnie do 3 miejsc po przecinku. */
export function formatNumber(value: number, maximumFractionDigits = 3, minimumFractionDigits = 0): string {
  const key = `${minimumFractionDigits}-${maximumFractionDigits}`
  let format = numberFormats.get(key)
  if (!format) {
    format = new Intl.NumberFormat('pl-PL', { maximumFractionDigits, minimumFractionDigits })
    numberFormats.set(key, format)
  }
  return format.format(value)
}
