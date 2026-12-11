import type { TodayResponse } from '@/shared/schemas/today'

export interface DayProgress {
  done: number
  total: number
}

/**
 * Pasek dnia: zrobione / (należne dziś − dzień wolny). `partial` i `skipped` liczą się jako niezrobione.
 * Rozszerzalne o zadania w etapie 3.
 */
export function computeDayProgress(today: Pick<TodayResponse, 'habits'>): DayProgress {
  let done = 0
  let total = 0
  for (const habit of today.habits.items) {
    if (habit.log?.status === 'freeze') continue
    total++
    if (habit.log?.status === 'done') done++
  }
  return { done, total }
}
