import { addDays } from '@/shared/date'
import { ALL_DAYS_MASK, countDueDays, isDueOn, round3 } from '@/shared/habits'
import { PROGRESSION_DAYS, progressionWindow, suggestedTarget, valuesPeriods, weekNumber, type ValuesRange } from '@/shared/habitValues'
import type { HabitValuesResponse } from '@/shared/schemas/habits'
import type { ProgressionWindow, ValuesTotals } from '@/db/queries/habitValues'
import type { Progression } from '@/shared/schemas/habits'

export interface ValuesInput {
  range: ValuesRange
  today: string
  startDate: string
  mask: number
  target: number | null
  unit: string | null
  totals: ValuesTotals | undefined
  /** 30d: wpisy z okresu bieżącego. */
  logs: readonly { date: string; status: string; value: number }[]
  /** 12w: agregaty tygodniowe z SQL. */
  weekly: readonly { w: number; sum: number; excl: number }[]
}

const max = (a: string, b: string) => (a > b ? a : b)
const min = (a: string, b: string) => (a < b ? a : b)

/** Dni należne w [from, to] od `start`, pomniejszone o „wolne/pominięte”. */
function dueDays(from: string, to: string, start: string, mask: number, excl: number): number {
  return Math.max(countDueDays(max(from, start), to, mask) - excl, 0)
}

/**
 * Składa odpowiedź `/values` z agregatów SQL. Dni należne bez wpisu to 0 (od `start_date`), z wyjątkiem dnia dzisiejszego,
 * który jeszcze trwa; „dzień wolny”/„pominięte” wypadają ze średniej. Czyste (bez I/O).
 */
export function buildHabitValues(input: ValuesInput): HabitValuesResponse {
  const { range, today, startDate, mask } = input
  const { cur, prev } = valuesPeriods(range, today)
  const t = input.totals
  const end = Number(t?.todayLogged ?? 0) > 0 ? today : addDays(today, -1)

  const curDays = dueDays(cur.from, end, startDate, mask, Number(t?.curExcl ?? 0))
  const prevDays = dueDays(prev.from, prev.to, startDate, mask, Number(t?.prevExcl ?? 0))
  const average = curDays > 0 ? round3(Number(t?.curSum ?? 0) / curDays) : null
  const prevAverage = prevDays > 0 ? round3(Number(t?.prevSum ?? 0) / prevDays) : null

  const points: HabitValuesResponse['points'] = []
  if (range === '30d') {
    const byDate = new Map(input.logs.map((l) => [l.date, l]))
    for (let d = cur.from; d <= today; d = addDays(d, 1)) {
      const log = byDate.get(d)
      const counted = d >= startDate && d <= end && isDueOn(d, mask) && log?.status !== 'freeze' && log?.status !== 'skipped'
      points.push({ date: d, value: counted ? round3(log?.value ?? 0) : null })
    }
  } else {
    const weeks = new Map(input.weekly.map((r) => [Number(r.w), r]))
    for (let monday = cur.from; monday <= today; monday = addDays(monday, 7)) {
      const row = weeks.get(weekNumber(monday))
      const days = dueDays(monday, min(addDays(monday, 6), end), startDate, mask, Number(row?.excl ?? 0))
      points.push({ date: monday, value: days > 0 ? round3(Number(row?.sum ?? 0) / days) : null })
    }
  }

  return {
    range,
    from: cur.from,
    to: today,
    target: input.target,
    unit: input.unit,
    points,
    average,
    achievedRate: curDays > 0 ? Math.min(Math.round((Number(t?.curHit ?? 0) / curDays) * 100), 100) : null,
    prevAverage,
    delta: average !== null && prevAverage !== null ? round3(average - prevAverage) : null,
    days: curDays,
  }
}

interface ProgressionHabit {
  id: number
  type: 'bool' | 'quantity'
  scheduleType: 'daily' | 'weekdays' | 'per_week'
  scheduleDays: number | null
  target: number | null
  step: number | null
  startDate: string
}

/** Okno 7 ostatnich należnych dni dla nawyku ilościowego (dziennego / wybranych dni); `null` = progresja nie dotyczy. */
export function progressionWindowFor(h: ProgressionHabit, today: string): ProgressionWindow | null {
  if (h.type !== 'quantity' || h.target === null || h.scheduleType === 'per_week') return null
  const w = progressionWindow(today, h.startDate, h.scheduleDays ?? ALL_DAYS_MASK)
  return w ? { habitId: h.id, ...w } : null
}

/** Propozycja podniesienia celu, gdy cel osiągnięto we wszystkich dniach okna. */
export function toProgression(h: Pick<ProgressionHabit, 'target' | 'step'>, achievedDays: number | undefined): Progression {
  return h.target !== null && achievedDays === PROGRESSION_DAYS ? { suggestedTarget: suggestedTarget(h.target, h.step ?? 1) } : null
}
