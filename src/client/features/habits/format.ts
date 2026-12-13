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

/** „1,5 / 2 l” — postęp ilościowy z przecinkiem dziesiętnym. */
export function formatQuantity(value: number, target: number, unit: string): string {
  const scale = displayScale(unit, target)
  return `${formatNumber(value / scale.factor)} / ${formatNumber(target / scale.factor)} ${scale.unit}`
}

/** „+250 ml” — krok zawsze w jednostce bazowej. */
export function formatStepLabel(step: number, unit: string): string {
  return `+${formatNumber(step)} ${unit}`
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
