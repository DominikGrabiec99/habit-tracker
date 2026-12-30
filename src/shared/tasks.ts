import { addDays, daysInMonth } from './date'
import { daysToMask, HABIT_COLORS, isDueOn } from './habits'

export const TASK_TITLE_MAX = 200
export const TASK_NOTES_MAX = 2000
export const TAG_NAME_MAX = 20
export const MAX_TAGS = 50
export const MAX_TAGS_PER_TASK = 10
export const MAX_SUBTASKS = 30
/** Lista otwartych zadań: pobieramy limit + 1, żeby wykryć obcięcie. */
export const OPEN_TASKS_LIMIT = 500
export const OVERDUE_TODAY_LIMIT = 100
/** Najwięcej zadań kopiowanych jednym „Skopiuj dzień”. */
export const COPY_DAY_LIMIT = 100
export const DONE_PAGE_SIZE = 30
/** Lista zadań bez daty do wybrania w arkuszu dodawania. */
export const BACKLOG_LIMIT = 100
/** Najwięcej zadań planowanych jednym żądaniem `schedule-many`. */
export const SCHEDULE_MANY_LIMIT = 50

export const TAG_COLORS = HABIT_COLORS
export type Recurrence =
  | { type: 'daily' }
  | { type: 'weekly'; day: number }
  | { type: 'weekdays'; days: readonly number[] }
  | { type: 'monthly'; monthDay: number }

/** Pierwszy dzień reguły ŚCIŚLE po `after` (YYYY-MM-DD). Miesięczne: przycinane do ostatniego dnia miesiąca. */
export function nextOccurrence(rule: Recurrence, after: string): string {
  if (rule.type === 'daily') return addDays(after, 1)
  if (rule.type === 'weekly' || rule.type === 'weekdays') {
    const mask = daysToMask(rule.type === 'weekly' ? [rule.day] : rule.days)
    for (let i = 1; i <= 7; i++) {
      const day = addDays(after, i)
      if (isDueOn(day, mask)) return day
    }
    return addDays(after, 1)
  }
  let year = Number(after.slice(0, 4))
  let month = Number(after.slice(5, 7))
  for (let i = 0; i < 3; i++) {
    const dom = Math.min(rule.monthDay, daysInMonth(year, month))
    const candidate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(dom).padStart(2, '0')}`
    if (candidate > after) return candidate
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }
  return addDays(after, 1)
}
