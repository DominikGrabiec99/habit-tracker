import { todayInWarsaw } from '@/shared/date'
import { periodStartFor } from '@/shared/goals'
import type { GoalPeriod } from '@/shared/schemas/goals'
import { queryKeys } from './queryKeys'

/**
 * Whitelista zapytań zapisywanych w IndexedDB — tylko to, co daje odczyt offline głównych ekranów:
 * sesja, Dziś, listy nawyków i otwartych zadań (też bez daty), tagi, cele bieżących okresów, ustawienia powiadomień,
 * lista projektów, lista dziennika i zakres kalendarza obejmujący dziś.
 * Dziś wybranego innego dnia (`['today', data]`) nie jest zapisywane — offline tylko dla dziś.
 * Statystyki, szczegóły, inne zakresy kalendarza i przeglądy żyją tylko w pamięci (gcTime).
 */
export function shouldPersistQuery(queryKey: readonly unknown[], today: string = todayInWarsaw()): boolean {
  const is = (key: readonly unknown[]) => key.length === queryKey.length && key.every((part, i) => part === queryKey[i])
  if (is(queryKeys.me) || is(queryKeys.today) || is(queryKeys.habitsList) || is(queryKeys.tasksOpen)) return true
  if (is(queryKeys.tasksBacklog)) return true
  if (is(queryKeys.tags) || is(queryKeys.notificationSettings)) return true
  if (is(queryKeys.projectsList) || is(queryKeys.journalList)) return true
  const [root, kind, period, start] = queryKey
  if (root === 'calendar' && queryKey.length === 3 && typeof kind === 'string' && typeof period === 'string') {
    return kind <= today && today <= period
  }
  if (root === 'goals' && kind === 'list' && queryKey.length === 4 && typeof period === 'string' && typeof start === 'string') {
    return start === periodStartFor(period as GoalPeriod, today)
  }
  return false
}
