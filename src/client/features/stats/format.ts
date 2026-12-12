import { WEEKDAY_SHORT, type StatsRange } from '@/shared/stats'
import { formatPeriodTitle } from '@/client/features/goals/format'
import type { StatsResponse } from '@/shared/schemas/stats'

const numberPl = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 1, minimumFractionDigits: 1 })
const monthShort = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', month: 'short' })

/** Polska odmiana: 1 → one, 2–4 (poza 12–14) → few, reszta → many. */
export function plural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n)
  if (abs === 1) return one
  const lastTwo = abs % 100
  const last = abs % 10
  return last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14) ? few : many
}

export function formatDecimal(value: number): string {
  return numberPl.format(value)
}

export function formatRangeTitle(range: StatsRange, from: string): string {
  if (range === 'year') return from.slice(0, 4)
  return formatPeriodTitle(range, from)
}

export const RANGE_LABEL: Record<StatsRange, string> = { week: 'Tydzień', month: 'Miesiąc', year: 'Rok' }
export const RANGE_NAV_LABEL: Record<StatsRange, { prev: string; next: string }> = {
  week: { prev: 'Poprzedni tydzień', next: 'Następny tydzień' },
  month: { prev: 'Poprzedni miesiąc', next: 'Następny miesiąc' },
  year: { prev: 'Poprzedni rok', next: 'Następny rok' },
}
const PREVIOUS_LABEL: Record<StatsRange, string> = { week: 'poprzedniego tygodnia', month: 'poprzedniego miesiąca', year: 'poprzedniego roku' }

/** „+4 pp względem poprzedniego tygodnia” (znak i słowa, nie tylko kolor). */
export function formatDelta(delta: number | null, range: StatsRange): string | null {
  if (delta === null) return null
  if (delta === 0) return `Bez zmian względem ${PREVIOUS_LABEL[range]}`
  const sign = delta > 0 ? '+' : '−'
  return `${sign}${Math.abs(delta)} pp względem ${PREVIOUS_LABEL[range]}`
}

export function formatStreak(streak: StatsResponse['streaks'][number]): string {
  return streak.unit === 'days'
    ? `${streak.length} ${plural(streak.length, 'dzień', 'dni', 'dni')}`
    : `${streak.length} ${plural(streak.length, 'tydzień', 'tygodnie', 'tygodni')}`
}

/** Podpisy punktów wykresu w czasie + indeksy podpisów osi X. */
export function seriesLabels(range: StatsRange, points: StatsResponse['series']['points']) {
  const labels = points.map((p) => {
    const [, m, d] = p.date.split('-')
    return `${Number(d)}.${m}`
  })
  const ticks: { index: number; label: string }[] = []
  if (range === 'week') {
    points.forEach((_, i) => ticks.push({ index: i, label: WEEKDAY_SHORT[i] ?? '' }))
  } else if (range === 'month') {
    points.forEach((p, i) => {
      const day = Number(p.date.slice(8))
      if (day === 1 || day % 5 === 0) ticks.push({ index: i, label: String(day) })
    })
  } else {
    const year = points[Math.floor(points.length / 2)]?.date.slice(0, 4)
    let lastMonth = ''
    points.forEach((p, i) => {
      const month = p.date.slice(0, 7)
      // podpis przy pierwszym tygodniu (z poniedziałkiem) w danym miesiącu roku zakresu
      if (month !== lastMonth && p.date.slice(0, 4) === year) {
        const [y, m] = month.split('-').map(Number)
        ticks.push({ index: i, label: monthShort.format(new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, 1))).replace('.', '') })
      }
      lastMonth = month
    })
  }
  return { labels, ticks }
}
