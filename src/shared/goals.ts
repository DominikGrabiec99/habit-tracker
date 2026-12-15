import { addDays, daysInMonth, isValidDay, startOfWeek, weekdayIndex } from './date'

export type GoalPeriod = 'month' | 'week' | 'day'
export type GoalSource = 'manual' | 'habit' | 'tasks'

export const GOAL_TITLE_MAX = 120
export const GOAL_UNIT_MAX = 20
export const GOAL_TARGET_MAX = 1_000_000
export const GOALS_LIST_LIMIT = 100
export const GOAL_OPTIONS_LIMIT = 100
export const GOAL_TASKS_LIMIT = 50
export const JOURNAL_NOTE_MAX = 2000
export const JOURNAL_PAGE_SIZE = 30
export const JOURNAL_EDIT_DAYS = 7
export const PLAN_SIZE = 3
/** Jak daleko naprzód można planować Top 3 i kopiować dzień. */
export const PLAN_MAX_DAYS_AHEAD = 30

/** Okres bezpośrednio wyżej w hierarchii (dzień → tydzień → miesiąc). */
export const PARENT_PERIOD: Record<GoalPeriod, GoalPeriod | null> = { month: null, week: 'month', day: 'week' }

function parts(day: string): [number, number, number] {
  const [y, m, d] = day.split('-').map(Number)
  return [y ?? 0, m ?? 1, d ?? 1]
}

function monthStart(year: number, month: number): string {
  // `month` może wyjść poza 1–12 (przesunięcie o kilka miesięcy).
  const y = year + Math.floor((month - 1) / 12)
  const m = (((month - 1) % 12) + 12) % 12 + 1
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`
}

/** Początek okresu zawierającego `day`. */
export function periodStartFor(period: GoalPeriod, day: string): string {
  if (period === 'day') return day
  if (period === 'week') return startOfWeek(day)
  const [y, m] = parts(day)
  return monthStart(y, m)
}

/** Ostatni dzień okresu zaczynającego się w `start`. */
export function periodEnd(period: GoalPeriod, start: string): string {
  if (period === 'day') return start
  if (period === 'week') return addDays(start, 6)
  const [y, m] = parts(start)
  return `${start.slice(0, 8)}${String(daysInMonth(y, m)).padStart(2, '0')}`
}

/** Przesuwa początek okresu o `delta` okresów. */
export function shiftPeriod(period: GoalPeriod, start: string, delta: number): string {
  if (period === 'day') return addDays(start, delta)
  if (period === 'week') return addDays(start, 7 * delta)
  const [y, m] = parts(start)
  return monthStart(y, m + delta)
}

/** Czy `day` jest poprawnym początkiem okresu (1. dzień miesiąca / poniedziałek / dowolny dzień). */
export function isPeriodStart(period: GoalPeriod, day: string): boolean {
  if (!isValidDay(day)) return false
  if (period === 'month') return day.endsWith('-01')
  if (period === 'week') return weekdayIndex(day) === 0
  return true
}

/** Początek okresu nadrzędnego zawierającego okres; tydzień należy do miesiąca swojego poniedziałku. */
export function parentStartFor(period: GoalPeriod, start: string): string | null {
  const parent = PARENT_PERIOD[period]
  return parent ? periodStartFor(parent, start) : null
}

/** Numer tygodnia ISO 8601 dla dnia. */
export function isoWeekNumber(day: string): number {
  const thursday = addDays(startOfWeek(day), 3)
  const [y] = parts(thursday)
  const jan1 = `${String(y).padStart(4, '0')}-01-01`
  const firstThursday = addDays(startOfWeek(jan1), weekdayIndex(jan1) <= 3 ? 3 : 10)
  const diff = (Date.parse(`${thursday}T00:00:00Z`) - Date.parse(`${firstThursday}T00:00:00Z`)) / 86_400_000
  return Math.round(diff / 7) + 1
}
