import { capitalizeFirst, formatDayLongPl } from '@/client/lib/date'
import { formatDayMonth, formatMonthLong, formatNumber as formatNumberPl } from '@/client/lib/format'
import { isoWeekNumber, periodEnd } from '@/shared/goals'
import type { GoalDto, GoalPeriod } from '@/shared/schemas/goals'

/** „7–13 grudnia” albo „28 grudnia – 3 stycznia” (tydzień na przełomie miesięcy). */
export function formatWeekRange(start: string): string {
  const end = periodEnd('week', start)
  if (start.slice(0, 7) === end.slice(0, 7)) return `${Number(start.slice(8))}–${formatDayMonth(end)}`
  return `${formatDayMonth(start)} – ${formatDayMonth(end)}`
}

/** Nagłówek nawigacji okresu: „Tydzień 50 · 7–13 grudnia”, „Grudzień 2026”, „Piątek, 11 grudnia”. */
export function formatPeriodTitle(period: GoalPeriod, start: string): string {
  if (period === 'week') return `Tydzień ${isoWeekNumber(start)} · ${formatWeekRange(start)}`
  if (period === 'month') return `${capitalizeFirst(formatMonthLong(start))} ${start.slice(0, 4)}`
  return capitalizeFirst(formatDayLongPl(start))
}

/** Podpis karty celu nadrzędnego: „Cel miesiąca · grudzień”, „Cel tygodnia · 7–13 grudnia”. */
export function formatParentEyebrow(period: GoalPeriod, start: string): string {
  if (period === 'month') return `Cel miesiąca · ${formatMonthLong(start)}`
  if (period === 'week') return `Cel tygodnia · ${formatWeekRange(start)}`
  return `Cel dnia · ${formatDayMonth(start)}`
}

export const PERIOD_LABEL: Record<GoalPeriod, string> = { month: 'Miesiąc', week: 'Tydzień', day: 'Dzień' }

export const PERIOD_NAV_LABEL: Record<GoalPeriod, { prev: string; next: string }> = {
  month: { prev: 'Poprzedni miesiąc', next: 'Następny miesiąc' },
  week: { prev: 'Poprzedni tydzień', next: 'Następny tydzień' },
  day: { prev: 'Poprzedni dzień', next: 'Następny dzień' },
}

export function formatNumber(value: number): string {
  return formatNumberPl(value, 2)
}

/** „3 / 5 rozdz.”, „2 z 4 zadań” dla źródła „zadania” bez celu liczbowego. */
export function formatGoalValue(goal: Pick<GoalDto, 'value' | 'targetValue' | 'unit' | 'source' | 'taskCount' | 'measurable'>): string | null {
  if (!goal.measurable) return null
  const unit = goal.unit ? ` ${goal.unit}` : ''
  if (goal.targetValue !== null) return `${formatNumber(goal.value)} / ${formatNumber(goal.targetValue)}${unit}`
  return `${goal.taskCount.done} z ${goal.taskCount.total} zadań`
}

/** Dopiski pod tytułem celu („↳ część celu: …”, „↳ cel liczbowy, uzupełniany z nawyku …”). */
export function goalHints(goal: Pick<GoalDto, 'parentTitle' | 'source' | 'habitName' | 'measurable' | 'childCount' | 'taskCount'>): string[] {
  const hints: string[] = []
  if (goal.parentTitle) hints.push(`↳ część celu: ${goal.parentTitle}`)
  if (goal.source === 'habit' && goal.habitName) hints.push(`↳ cel liczbowy, uzupełniany z nawyku ${goal.habitName}`)
  else if (goal.source === 'tasks') hints.push('↳ postęp z podpiętych zadań')
  else if (!goal.measurable && goal.childCount > 0) hints.push(`↳ postęp z celów podrzędnych (${goal.childCount})`)
  return hints
}

/** Krok steppera ręcznego postępu zależny od wielkości celu. */
export function progressStep(target: number | null): number {
  if (target === null || target < 100) return 1
  return target < 1000 ? 10 : 100
}
