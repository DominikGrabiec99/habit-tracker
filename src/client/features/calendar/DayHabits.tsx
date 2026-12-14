import { HabitIconBadge } from '@/client/features/habits/HabitIconBadge'
import { isDueOn } from '@/shared/habits'
import type { CalendarHabit } from '@/shared/schemas/calendar'

/** Nawyki należne danego dnia — tylko podgląd (odhaczanie na ekranie Dziś). */
export function DayHabits({ habits, day }: { habits: CalendarHabit[]; day: string }) {
  const due = habits.filter((h) => h.startDate <= day && isDueOn(day, h.days))
  return (
    <section aria-labelledby="calendar-habits-title" className="flex flex-col gap-2">
      <h2 id="calendar-habits-title" className="font-display text-lg font-semibold">
        Nawyki tego dnia
      </h2>
      {due.length === 0 ? (
        <p className="text-[15px] text-muted-foreground">Brak nawyków na ten dzień.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {due.map((h) => (
            <li key={h.id} className="flex min-h-11 items-center gap-3 rounded-card border border-line bg-card px-3 py-2">
              <HabitIconBadge icon={h.icon} color={h.color} size={32} />
              <span className="min-w-0 break-words text-[15px]">{h.name}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted-foreground">Podgląd — nawyki odhaczasz na ekranie Dziś.</p>
    </section>
  )
}
