import { capitalizeFirst } from '@/client/lib/date'
import type { RecurrenceInput } from '@/shared/schemas/tasks'
import { DAY_SHORT_PL } from '@/client/features/habits/format'

function isPaucal(count: number): boolean {
  const mod10 = count % 10
  const mod100 = count % 100
  return mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)
}

/** „1 podzadanie”, „2 podzadania”, „5 podzadań”, „22 podzadania”. */
export function formatSubtasks(count: number): string {
  if (count === 1) return '1 podzadanie'
  return isPaucal(count) ? `${count} podzadania` : `${count} podzadań`
}

/** „1 zadanie”, „2 zadania”, „5 zadań”, „22 zadania”. */
export function formatTasks(count: number): string {
  if (count === 1) return '1 zadanie'
  return isPaucal(count) ? `${count} zadania` : `${count} zadań`
}

const dateFormatter = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })

/** „pt, 19 gru” dla dnia YYYY-MM-DD. */
export function formatTaskDate(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  if (!y || !m || !d) return day
  return dateFormatter
    .format(new Date(Date.UTC(y, m - 1, d)))
    .replace('.', '')
    .replace('.', '')
}

/** „codziennie”, „co tydzień (pt)”, „pon, śr, pt”, „co miesiąc (31.)”. */
export function formatRecurrence(rule: RecurrenceInput): string {
  switch (rule.type) {
    case 'daily':
      return 'codziennie'
    case 'weekly':
      return `co tydzień (${DAY_SHORT_PL[rule.day] ?? ''})`
    case 'weekdays': {
      const days = [...rule.days].sort((a, b) => a - b)
      return days.map((d) => DAY_SHORT_PL[d]).join(', ')
    }
    case 'monthly':
      return `co miesiąc (${rule.monthDay}.)`
  }
}

export function formatTaskMeta(date: string | null, startTime: string | null): string {
  if (!date) return 'Bez daty'
  return startTime ? `${capitalizeFirst(formatTaskDate(date))}, ${startTime}` : capitalizeFirst(formatTaskDate(date))
}

