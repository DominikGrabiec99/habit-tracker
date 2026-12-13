import { capitalizeFirst, isValidDay, weekdayIndex } from '@/client/lib/date'
import type { RecurrenceInput } from '@/shared/schemas/tasks'
import { formatMonthShort, WEEKDAY_SHORT } from '@/client/lib/format'
import { pluralPl } from '@/shared/plural'

/** „1 podzadanie”, „2 podzadania”, „5 podzadań”, „22 podzadania”. */
export function formatSubtasks(count: number): string {
  return `${count} ${pluralPl(count, 'podzadanie', 'podzadania', 'podzadań')}`
}

/** „1 zadanie”, „2 zadania”, „5 zadań”, „22 zadania”. */
export function formatTasks(count: number): string {
  return `${count} ${pluralPl(count, 'zadanie', 'zadania', 'zadań')}`
}

/** „pt, 19 gru” dla dnia YYYY-MM-DD. */
export function formatTaskDate(day: string): string {
  if (!isValidDay(day)) return day
  return `${WEEKDAY_SHORT[weekdayIndex(day)]}, ${Number(day.slice(8, 10))} ${formatMonthShort(day)}`
}

/** „codziennie”, „co tydzień (pt)”, „pn, śr, pt”, „co miesiąc (31.)”. */
export function formatRecurrence(rule: RecurrenceInput): string {
  switch (rule.type) {
    case 'daily':
      return 'codziennie'
    case 'weekly':
      return `co tydzień (${WEEKDAY_SHORT[rule.day] ?? ''})`
    case 'weekdays': {
      const days = [...rule.days].sort((a, b) => a - b)
      return days.map((d) => WEEKDAY_SHORT[d]).join(', ')
    }
    case 'monthly':
      return `co miesiąc (${rule.monthDay}.)`
  }
}

export function formatTaskMeta(date: string | null, startTime: string | null): string {
  if (!date) return 'Bez daty'
  return startTime ? `${capitalizeFirst(formatTaskDate(date))}, ${startTime}` : capitalizeFirst(formatTaskDate(date))
}

