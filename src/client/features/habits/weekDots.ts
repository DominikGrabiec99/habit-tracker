import { addDays, weekdayIndex } from '@/shared/date'
import { daysToMask } from '@/shared/habits'
import type { LogDto, Schedule } from '@/shared/schemas/habits'
import { DAY_SHORT_PL } from './format'

export type WeekDotKind = 'done' | 'missed' | 'freeze' | 'future' | 'off'

export interface WeekDot {
  date: string
  kind: WeekDotKind
  label: string
}

const KIND_LABEL: Record<WeekDotKind, string> = {
  done: 'zrobione',
  missed: 'niezrobione',
  freeze: 'dzień wolny',
  future: 'jeszcze nie',
  off: 'nie dotyczy',
}

export interface WeekDotsInput {
  weekStart: string
  today: string
  startDate: string
  schedule: Schedule
  logs: readonly Pick<LogDto, 'date' | 'status'>[]
}

/** 7 kropek (pn–nd) bieżącego tygodnia dla wiersza listy nawyków. */
export function buildWeekDots({ weekStart, today, startDate, schedule, logs }: WeekDotsInput): WeekDot[] {
  const byDate = new Map(logs.map((l) => [l.date, l.status]))
  const mask = schedule.type === 'weekdays' ? daysToMask(schedule.days) : 127
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i)
    const status = byDate.get(date)
    let kind: WeekDotKind
    if (status === 'done') kind = 'done'
    else if (status === 'freeze') kind = 'freeze'
    else if (date < startDate || ((mask >> weekdayIndex(date)) & 1) === 0) kind = 'off'
    else if (date >= today) kind = 'future'
    else kind = 'missed'
    return { date, kind, label: `${DAY_SHORT_PL[i]}: ${KIND_LABEL[kind]}` }
  })
}

export function describeWeekDots(dots: readonly WeekDot[]): string {
  return dots.map((d) => d.label).join(', ')
}
