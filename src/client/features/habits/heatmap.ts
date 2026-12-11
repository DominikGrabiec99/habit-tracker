import { addDays, formatDayLongPl } from '@/shared/date'
import { countDueDays, daysToMask, HEATMAP_DAYS, isDueOn } from '@/shared/habits'
import type { LogDto, Schedule } from '@/shared/schemas/habits'

export type HeatCellKind = 'full' | 'partial' | 'empty' | 'future'

export interface HeatCell {
  date: string
  kind: HeatCellKind
  label: string
}

export interface Heatmap {
  /** 84 komórki kolumnami (tydzień po tygodniu, pn–nd) — dla `grid-flow-col grid-rows-7`. */
  cells: HeatCell[]
  done: number
  /** Liczba dni należnych w oknie (null dla „X razy w tygodniu”). */
  due: number | null
  summary: string
}

const STATUS_LABEL: Record<LogDto['status'] | 'none', string> = {
  done: 'zrobione',
  partial: 'częściowo',
  skipped: 'pominięte',
  freeze: 'dzień wolny',
  none: 'brak wpisu',
}

export interface HeatmapInput {
  from: string
  today: string
  startDate: string
  schedule: Schedule
  logs: readonly LogDto[]
}

export function buildHeatmap({ from, today, startDate, schedule, logs }: HeatmapInput): Heatmap {
  const byDate = new Map(logs.map((l) => [l.date, l.status]))
  const mask = schedule.type === 'weekdays' ? daysToMask(schedule.days) : 127
  let done = 0
  const cells = Array.from({ length: HEATMAP_DAYS }, (_, i): HeatCell => {
    const date = addDays(from, i)
    const status = byDate.get(date)
    if (date > today) return { date, kind: 'future', label: `${formatDayLongPl(date)}: jeszcze nie` }
    if (status === 'done' && (schedule.type === 'per_week' || isDueOn(date, mask))) done++
    const kind: HeatCellKind = status === 'done' ? 'full' : status === 'partial' ? 'partial' : 'empty'
    return { date, kind, label: `${formatDayLongPl(date)}: ${STATUS_LABEL[status ?? 'none']}` }
  })
  const windowStart = startDate > from ? startDate : from
  const due = schedule.type === 'per_week' ? null : countDueDays(windowStart, today, mask)
  const summary =
    due === null ? `Ostatnie 12 tygodni: zrobione ${done} dni` : `Ostatnie 12 tygodni: zrobione ${done} z ${due} dni należnych`
  return { cells, done, due, summary }
}
