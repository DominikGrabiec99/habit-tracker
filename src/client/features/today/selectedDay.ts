import { addDays, capitalizeFirst, diffDays, formatDayLongPl, isValidDay } from '@/client/lib/date'
import { TODAY_RANGE_DAYS } from '@/shared/schemas/today'

/** Zakres dni do wyboru na ekranie Dziś: dziś ± 30 dni. */
export function selectableRange(today: string): { min: string; max: string } {
  return { min: addDays(today, -TODAY_RANGE_DAYS), max: addDays(today, TODAY_RANGE_DAYS) }
}

/** Dzień z adresu (`?date=`) albo `undefined`, gdy brak, nieprawidłowy, spoza zakresu lub równy dziś. */
export function selectableDay(value: unknown, today: string): string | undefined {
  if (typeof value !== 'string' || !isValidDay(value) || value === today) return undefined
  return Math.abs(diffDays(today, value)) <= TODAY_RANGE_DAYS ? value : undefined
}

/** Nagłówek ekranu: „Dziś” / „Jutro” / „Wczoraj” / nazwa dnia tygodnia. */
export function dayTitle(date: string, today: string): string {
  const diff = diffDays(today, date)
  if (diff === 0) return 'Dziś'
  if (diff === 1) return 'Jutro'
  if (diff === -1) return 'Wczoraj'
  return capitalizeFirst(formatDayLongPl(date).split(',')[0] ?? date)
}
