import { addDays } from '@/client/lib/date'

const KEY_PREFIX = 'ht-progression-dismissed:'
/** Na ile dni znika zamknięta propozycja (na karcie Dziś). */
const PROGRESSION_DISMISS_DAYS = 14

/** Czy propozycja dla nawyku została zamknięta w ciągu ostatnich 14 dni; błąd localStorage → nie zamknięta. */
export function isProgressionDismissed(habitId: number, today: string): boolean {
  try {
    const stored = localStorage.getItem(`${KEY_PREFIX}${habitId}`)
    return stored !== null && /^\d{4}-\d{2}-\d{2}$/.test(stored) && today <= addDays(stored, PROGRESSION_DISMISS_DAYS)
  } catch {
    return false
  }
}

/** Zapamiętuje zamknięcie (best effort — bez localStorage propozycja wróci po przeładowaniu). */
export function dismissProgression(habitId: number, today: string): void {
  try {
    localStorage.setItem(`${KEY_PREFIX}${habitId}`, today)
  } catch {
    // Tryb prywatny / zablokowany localStorage.
  }
}
