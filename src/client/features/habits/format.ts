import { pluralPl } from '@/shared/plural'
import { formatNumber, WEEKDAY_SHORT } from '@/client/lib/format'
import type { Schedule } from '@/shared/schemas/habits'

export const DAY_TOGGLE_PL = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'] as const

/** „codziennie, 18:00”, „pn–pt”, „pn, śr, pt”, „3× w tygodniu”. */
export function formatSchedule(schedule: Schedule, reminderTime?: string | null): string {
  let base: string
  if (schedule.type === 'daily') base = 'codziennie'
  else if (schedule.type === 'per_week') base = `${schedule.times}× w tygodniu`
  else {
    const days = [...schedule.days].sort((a, b) => a - b)
    const isWorkWeek = days.length === 5 && days.every((d, i) => d === i)
    base = isWorkWeek ? 'pn–pt' : days.map((d) => WEEKDAY_SHORT[d]).join(', ')
  }
  return reminderTime ? `${base}, ${reminderTime}` : base
}

/** ml (cel ≥ 1000) → litry, g (cel ≥ 1000) → kilogramy; inne jednostki bez zmian. */
function displayScale(unit: string, target: number): { factor: number; unit: string } {
  if (unit === 'ml' && target >= 1000) return { factor: 1000, unit: 'l' }
  if (unit === 'g' && target >= 1000) return { factor: 1000, unit: 'kg' }
  return { factor: 1, unit }
}

/** Formy [1, 2–4, 5+] jednostek, które da się odmienić; każda forma (w tym wpisana przez użytkownika) wskazuje na całą trójkę. */
const UNIT_FORMS: readonly (readonly [string, string, string])[] = [
  ['porcja', 'porcje', 'porcji'],
  ['szklanka', 'szklanki', 'szklanek'],
  ['strona', 'strony', 'stron'],
]
const UNIT_FORMS_BY_NAME = new Map(UNIT_FORMS.flatMap((forms) => forms.map((name) => [name, forms] as const)))

/** Odmienia jednostkę przy liczbie (porcja/porcje/porcji); jednostki spoza mapy (ml, g, km…) bez zmian. */
export function formatUnit(count: number, unit: string): string {
  const forms = UNIT_FORMS_BY_NAME.get(unit.trim().toLowerCase())
  return forms ? pluralPl(count, forms[0], forms[1], forms[2]) : unit
}

/** „1,5 / 2 l” — postęp ilościowy z przecinkiem dziesiętnym. */
export function formatQuantity(value: number, target: number, unit: string): string {
  const scale = displayScale(unit, target)
  return `${formatNumber(value / scale.factor)} / ${formatNumber(target / scale.factor)} ${formatUnit(target / scale.factor, scale.unit)}`
}

/** „+250 ml” — krok zawsze w jednostce bazowej. */
export function formatStepLabel(step: number, unit: string): string {
  return `+${formatNumber(step)} ${formatUnit(step, unit)}`
}

/** Sama jednostka serii: „dzień”/„dni”, „tydz.”/„tyg.”. */
export function streakUnitLabel(count: number, unit: 'days' | 'weeks' = 'days'): string {
  if (unit === 'weeks') return count === 1 ? 'tydz.' : 'tyg.'
  return count === 1 ? 'dzień' : 'dni'
}

/** Liczba serii; gdy ucięta oknem liczenia — „120+”. */
export function formatStreakCount(count: number, capped = false): string {
  return capped ? `${count}+` : String(count)
}

/** „1 dzień”, „2 dni”, „12 dni”, „120+ dni”; tygodnie: „1 tydz.”, „4 tyg.”. */
export function formatStreak(count: number, unit: 'days' | 'weeks' = 'days', capped = false): string {
  return `${formatStreakCount(count, capped)} ${streakUnitLabel(capped ? 2 : count, unit)}`
}

export function formatPercent(rate: number | null): string {
  return rate === null ? '—' : `${Math.round(rate * 100)}%`
}

/** „+180 ml dziennie vs poprzednie 30 dni”; `null` gdy brak poprzedniego okresu do porównania. */
export function formatDelta(delta: number | null, unit: string, prevLabel: string): string | null {
  if (delta === null) return null
  const rounded = Math.round(delta * 10) / 10
  const amount = `${formatNumber(Math.abs(rounded), 1)}${unit ? ` ${unit}` : ''}`
  if (rounded === 0) return `Bez zmiany średniej dziennej vs ${prevLabel}`
  return `${rounded > 0 ? '+' : '−'}${amount} dziennie vs ${prevLabel}`
}

/** Górna granica osi wykresu: najbliższa „ładna” wartość (1, 2, 2,5, 5 × 10^n) nie mniejsza niż `value`. */
export function niceMax(value: number): number {
  if (!(value > 0)) return 1
  const exponent = Math.floor(Math.log10(value))
  const base = 10 ** exponent
  const fraction = value / base
  const nice = [1, 2, 2.5, 5, 10].find((n) => fraction <= n + 1e-9) ?? 10
  return Math.round(nice * base * 1000) / 1000
}
