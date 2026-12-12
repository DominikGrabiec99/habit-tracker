import type { TodayResponse } from '@/shared/schemas/today'

export interface DayProgress {
  done: number
  total: number
}

/**
 * Pasek dnia: zrobione / (należne dziś − dzień wolny). `partial` i `skipped` liczą się jako niezrobione.
 * Zadania: dzisiejsze i zaległe (zrobione dziś) — podzadania się nie liczą.
 */
export function computeDayProgress(today: { habits: TodayResponse['habits']; tasks?: Pick<TodayResponse['tasks'], 'items' | 'overdue'> }): DayProgress {
  let done = 0
  let total = 0
  for (const habit of today.habits.items) {
    if (habit.log?.status === 'freeze') continue
    total++
    if (habit.log?.status === 'done') done++
  }
  for (const task of [...(today.tasks?.items ?? []), ...(today.tasks?.overdue ?? [])]) {
    total++
    if (task.status === 'done') done++
  }
  return { done, total }
}
