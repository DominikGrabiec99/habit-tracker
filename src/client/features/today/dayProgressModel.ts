import type { TodayResponse } from '@/shared/schemas/today'

export interface DayProgress {
  done: number
  total: number
}

/**
 * Pasek dnia: zrobione / (należne dziś − dzień wolny). `partial` i `skipped` liczą się jako niezrobione.
 * Zadania: dzisiejsze i zaległe (zrobione dziś) — podzadania się nie liczą.
 * Cele dnia: każdy to jedna pozycja (zrobiony = `done`). Top 3 to tylko widok — nie liczy się drugi raz.
 */
export function computeDayProgress(today: {
  habits: TodayResponse['habits']
  tasks?: Pick<TodayResponse['tasks'], 'items' | 'overdue'>
  goals?: TodayResponse['goals']
}): DayProgress {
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
  for (const goal of today.goals?.items ?? []) {
    total++
    if (goal.done) done++
  }
  return { done, total }
}

/** Kafle podsumowania dnia: nawyki bez „dnia wolnego” (jak pasek dnia). */
export function habitProgress(habits: TodayResponse['habits']): DayProgress {
  return computeDayProgress({ habits })
}

export function planProgress(plan: TodayResponse['plan']): DayProgress {
  return { done: plan.items.filter((i) => i.done).length, total: plan.items.length }
}
