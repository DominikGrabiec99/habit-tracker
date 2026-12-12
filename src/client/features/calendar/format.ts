import { addDays, capitalizeFirst, startOfWeek, weekdayIndex } from '@/client/lib/date'
import type { CalendarView } from './layout'

const dayMonth = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', day: 'numeric', month: 'long' })
const monthName = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', month: 'long' })
const weekdayLong = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', weekday: 'long' })
const WEEKDAY_ABBR = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'] as const

function utc(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1))
}

export function monthYear(day: string): string {
  return `${capitalizeFirst(monthName.format(utc(day)))} ${day.slice(0, 4)}`
}

export function dayOfMonth(day: string): number {
  return Number(day.slice(8, 10))
}

/** Dwuliterowy skrót dnia tygodnia: „pn”, „wt”, „śr”, „cz”, „pt”, „sb”, „nd”. */
export function weekdayAbbr(day: string): string {
  return WEEKDAY_ABBR[weekdayIndex(day)] ?? ''
}

/** „piątek, 11 grudnia” (pełna etykieta do czytników ekranu i nagłówka dnia). */
export function dayLabel(day: string): string {
  return `${weekdayLong.format(utc(day))}, ${dayMonth.format(utc(day))}`
}

/** Nagłówek zakresu: tytuł („7–13 grudnia”) nad podtytułem („Grudzień 2026”). */
export function formatRange(view: CalendarView, date: string): { title: string; subtitle: string | null } {
  if (view === 'month') return { title: monthYear(date), subtitle: null }
  if (view === 'day') return { title: capitalizeFirst(dayLabel(date)), subtitle: monthYear(date) }
  const monday = startOfWeek(date)
  const sunday = addDays(monday, 6)
  if (monday.slice(0, 7) === sunday.slice(0, 7)) {
    const genitive = dayMonth.format(utc(monday)).split(' ').slice(1).join(' ')
    return { title: `${dayOfMonth(monday)}–${dayOfMonth(sunday)} ${genitive}`, subtitle: monthYear(monday) }
  }
  return {
    title: `${dayMonth.format(utc(monday))} – ${dayMonth.format(utc(sunday))}`,
    subtitle: monday.slice(0, 4) === sunday.slice(0, 4) ? `${capitalizeFirst(monthName.format(utc(monday)))} – ${capitalizeFirst(monthName.format(utc(sunday)))} ${monday.slice(0, 4)}` : `${monthYear(monday)} – ${monthYear(sunday)}`,
  }
}

const NAV_LABELS: Record<CalendarView, { prev: string; next: string }> = {
  day: { prev: 'Poprzedni dzień', next: 'Następny dzień' },
  week: { prev: 'Poprzedni tydzień', next: 'Następny tydzień' },
  month: { prev: 'Poprzedni miesiąc', next: 'Następny miesiąc' },
}
export const navLabels = (view: CalendarView) => NAV_LABELS[view]
