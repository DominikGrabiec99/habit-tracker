// Daty w testach e2e liczone tymi samymi funkcjami co aplikacja (Europe/Warsaw).
import { addDays, startOfWeek, todayInWarsaw } from '../../../src/shared/date'

/** Dzisiejszy dzień (YYYY-MM-DD, Europe/Warsaw) przesunięty o `offsetDays`. */
export function warsawToday(offsetDays = 0): string {
  return addDays(todayInWarsaw(), offsetDays)
}

/** Poniedziałek tygodnia zawierającego dzień. */
export function weekStart(day: string): string {
  return startOfWeek(day)
}

export function addWeeks(day: string, weeks: number): string {
  return addDays(day, 7 * weeks)
}

export function monthStart(day: string): string {
  return `${day.slice(0, 7)}-01`
}

/** Dzień bieżącego tygodnia: 0 = poniedziałek, 6 = niedziela. */
export function weekDay(offset: number): string {
  return addDays(startOfWeek(todayInWarsaw()), offset)
}
