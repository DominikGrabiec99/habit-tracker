import { addDays, dayNumber, startOfWeek } from './date'
import { isDueOn, round3 } from './habits'

/** Zakresy wykresu postępu nawyku ilościowego: 30 dni (wartości dzienne) albo 12 tygodni (średnie tygodniowe). */
export const VALUES_RANGES = ['30d', '12w'] as const
export type ValuesRange = (typeof VALUES_RANGES)[number]

export const VALUES_RANGE_LABEL: Record<ValuesRange, string> = { '30d': '30 dni', '12w': '12 tygodni' }
/** Fraza „poprzednie …” w opisie zmiany średniej. */
export const VALUES_PREV_LABEL: Record<ValuesRange, string> = { '30d': 'poprzednie 30 dni', '12w': 'poprzednie 12 tygodni' }

/** Liczba należnych dni z rzędu (bez „dzień wolny”/„pominięte”), po których proponujemy podniesienie celu. */
export const PROGRESSION_DAYS = 7

export interface DayRange {
  from: string
  to: string
}

/** Okres bieżący (do dziś) i poprzedni o tej samej długości; 12 tygodni liczone od poniedziałków. */
export function valuesPeriods(range: ValuesRange, today: string): { cur: DayRange; prev: DayRange } {
  if (range === '30d') {
    return { cur: { from: addDays(today, -29), to: today }, prev: { from: addDays(today, -59), to: addDays(today, -30) } }
  }
  const from = addDays(startOfWeek(today), -77)
  return { cur: { from, to: today }, prev: { from: addDays(from, -84), to: addDays(from, -1) } }
}

/** Numer tygodnia (dni od 2000-01-03 / 7) — odpowiednik SQL-owego `DAY_NO(date) / 7`. */
export function weekNumber(day: string): number {
  return Math.floor(dayNumber(day) / 7)
}

/**
 * Okno „ostatnich 7 należnych dni” przed dziś (dziś jeszcze trwa, więc nie wchodzi) dla progresji celu.
 * `null`, gdy od `startDate` upłynęło mniej niż 7 należnych dni.
 */
export function progressionWindow(today: string, startDate: string, mask: number): DayRange | null {
  let day = addDays(today, -1)
  let found = 0
  let first = day
  for (let i = 0; i < PROGRESSION_DAYS * 7 && found < PROGRESSION_DAYS && day >= startDate; i++) {
    if (isDueOn(day, mask)) {
      found++
      first = day
    }
    day = addDays(day, -1)
  }
  return found === PROGRESSION_DAYS ? { from: first, to: addDays(today, -1) } : null
}

/** Proponowany nowy cel = obecny cel + krok. */
export function suggestedTarget(target: number, step: number): number {
  return round3(target + step)
}
