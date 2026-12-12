import { addDays } from './date'
import { periodEnd, shiftPeriod, periodStartFor } from './goals'

export type StatsRange = 'week' | 'month' | 'year'
export const STATS_RANGES: readonly StatsRange[] = ['week', 'month', 'year']

/** Okno liczenia „najdłuższych serii” (dni wstecz od dziś) — ogranicza liczbę czytanych wierszy. */
export const STATS_STREAK_DAYS = 365
export const STATS_TOP_STREAKS = 3
/** Minimalna liczba dni tygodnia z danymi, by wygenerować wniosek wykresu. */
export const MIN_WEEKDAYS_FOR_CONCLUSION = 3
/** Różnica (pp), poniżej której uznajemy realizację za wyrównaną. */
export const EVEN_THRESHOLD_PP = 5

export interface Period {
  from: string
  to: string
}

function yearStart(day: string): string {
  return `${day.slice(0, 4)}-01-01`
}

/** Okres (pn–nd, miesiąc kalendarzowy, rok kalendarzowy) zawierający `date`. */
export function statsPeriod(range: StatsRange, date: string): Period {
  if (range === 'year') return { from: yearStart(date), to: `${date.slice(0, 4)}-12-31` }
  const from = periodStartFor(range, date)
  return { from, to: periodEnd(range, from) }
}

/** Okres przesunięty o `delta` okresów (ujemne = wcześniejszy). */
export function shiftStatsPeriod(range: StatsRange, from: string, delta: number): Period {
  if (range === 'year') {
    const year = Number(from.slice(0, 4)) + delta
    const start = `${String(year).padStart(4, '0')}-01-01`
    return { from: start, to: `${String(year).padStart(4, '0')}-12-31` }
  }
  const start = shiftPeriod(range, from, delta)
  return { from: start, to: periodEnd(range, start) }
}

/** Ostatni dzień okresu, który już trwa (okres bieżący jest obcięty do dziś). */
export function effectiveEnd(period: Period, today: string): string {
  return period.to < today ? period.to : today
}

/** Dni (YYYY-MM-DD) od `from` do `to` włącznie. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

export function percent(numerator: number, denominator: number): number | null {
  return denominator > 0 ? Math.round((numerator / denominator) * 100) : null
}

export const WEEKDAY_SHORT = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'] as const
export const WEEKDAY_NAME = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'] as const

export interface WeekdayConclusion {
  title: string
  subtitle: string | null
}

/**
 * Wniosek do tytułu wykresu dni tygodnia (indeks 0 = pn). Wymaga >= 3 dni z danymi;
 * „weekend” gdy sb i nd mają dane i każdy z nich jest o >= 5 pp poniżej średniej pn–pt.
 */
export function weekdayConclusion(rates: readonly (number | null)[]): WeekdayConclusion | null {
  const known = rates.flatMap((rate, day) => (rate === null ? [] : [{ day, rate }]))
  if (known.length < MIN_WEEKDAYS_FOR_CONCLUSION) return null
  const sorted = [...known].sort((a, b) => a.rate - b.rate || a.day - b.day)
  const weakest = sorted[0]
  const strongest = known.reduce((best, k) => (k.rate > best.rate ? k : best))
  if (!weakest || !strongest) return null
  if (strongest.rate - weakest.rate < EVEN_THRESHOLD_PP) {
    return { title: 'Realizacja jest wyrównana przez cały tydzień', subtitle: null }
  }
  const avg = (list: { rate: number }[]) => list.reduce((s, x) => s + x.rate, 0) / list.length
  const weekend = known.filter((k) => k.day >= 5)
  const workdays = known.filter((k) => k.day < 5)
  const strongestText = `Najmocniejszy dzień: ${WEEKDAY_NAME[strongest.day]} (${strongest.rate}%)`
  if (weekend.length === 2 && workdays.length > 0 && weekend.every((w) => avg(workdays) - w.rate >= EVEN_THRESHOLD_PP)) {
    return { title: 'Najsłabszy jest weekend', subtitle: strongestText }
  }
  return { title: `Najsłabszy dzień: ${WEEKDAY_NAME[weakest.day]} (${weakest.rate}%)`, subtitle: strongestText }
}

/** Średnia z wartości nie-null; `null` gdy brak. */
export function averageRate(rates: readonly (number | null)[]): number | null {
  const known = rates.filter((r): r is number => r !== null)
  return known.length === 0 ? null : known.reduce((s, r) => s + r, 0) / known.length
}

/** Słupek „poniżej średniej” — kolor ostrzegawczy. */
export function isBelowAverage(rate: number | null, average: number | null): boolean {
  return rate !== null && average !== null && rate < average
}

/** Wartość `dayIndex` należy do weekendu (sb, nd). */
export function isWeekend(dayIndex: number): boolean {
  return dayIndex >= 5
}

/** Skala liniowa domena → zakres (zakres może być odwrócony, np. oś Y w SVG). */
export function scaleLinear(domain: readonly [number, number], range: readonly [number, number]): (value: number) => number {
  const [d0, d1] = domain
  const [r0, r1] = range
  const span = d1 - d0
  return (value) => (span === 0 ? r0 : r0 + ((value - d0) / span) * (r1 - r0))
}

/** Pozycje X `count` punktów równomiernie w [left, right]; pojedynczy punkt na środku. */
export function evenPositions(count: number, left: number, right: number): number[] {
  if (count <= 0) return []
  if (count === 1) return [(left + right) / 2]
  return Array.from({ length: count }, (_, i) => left + ((right - left) * i) / (count - 1))
}

export interface PlotPoint {
  x: number
  y: number | null
}

/** Ścieżka SVG linii; `null` przerywa linię (brak danych), pojedynczy punkt to „M x y”. */
export function linePath(points: readonly PlotPoint[]): string {
  const parts: string[] = []
  let open = false
  for (const p of points) {
    if (p.y === null) {
      open = false
      continue
    }
    parts.push(`${open ? 'L' : 'M'}${round1(p.x)} ${round1(p.y)}`)
    open = true
  }
  return parts.join(' ')
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

/** Opis wykresu do `aria-label`: „pn 80%, wt 60%, śr brak danych”. */
export function describeSeries(labels: readonly string[], values: readonly (number | null)[]): string {
  return labels.map((label, i) => `${label} ${values[i] === null || values[i] === undefined ? 'brak danych' : `${values[i]}%`}`).join(', ')
}
