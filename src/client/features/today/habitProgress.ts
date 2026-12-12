import { formatStreak } from '@/client/features/habits/format'
import { isDueOn, scheduleToMask } from '@/shared/habits'
import type { TodayHabit } from '@/shared/schemas/today'

/**
 * Tekst postępu na karcie nawyku: seria po uwzględnieniu dzisiejszego wpisu; dla „X razy w tyg.” — postęp tygodnia.
 * Gdy `streakStale` (dzisiejsze „pominięte” zmienione optimistic na „zrobione”), `streakBefore` jest wyzerowane
 * przez pominięcie, więc „Seria: 1” byłaby myląca — pokazujemy ją dopiero po odświeżeniu danych z serwera.
 */
export function progressText(habit: TodayHabit, done: boolean, date: string): string | null {
  if (habit.schedule.type === 'per_week') return `${habit.weekDone + (done ? 1 : 0)}/${habit.schedule.times} w tym tygodniu`
  if (habit.streakStale) return null
  const streak = habit.streakBefore + (done && isDueOn(date, scheduleToMask(habit.schedule)) ? 1 : 0)
  return streak > 0 ? `Seria: ${formatStreak(streak, 'days', habit.streakCapped)}` : null
}
