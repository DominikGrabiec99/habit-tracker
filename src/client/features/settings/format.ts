const timeFormat = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' })
const dateFormat = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'short', year: 'numeric' })
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit' })

/** „przed chwilą”, „dziś, 14:05”, „wczoraj, 09:30”, „3 gru 2026” — ostatnia aktywność urządzenia. */
export function formatLastActivity(iso: string, now: Date = new Date()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'brak danych'
  const diffMin = (now.getTime() - date.getTime()) / 60_000
  if (diffMin >= 0 && diffMin < 5) return 'przed chwilą'
  const day = dayKey.format(date)
  if (day === dayKey.format(now)) return `dziś, ${timeFormat.format(date)}`
  if (day === dayKey.format(new Date(now.getTime() - 86_400_000))) return `wczoraj, ${timeFormat.format(date)}`
  return dateFormat.format(date).replace(/\.$/, '')
}

export function formatAddedDate(iso: string): string {
  return dateFormat.format(new Date(iso))
}
