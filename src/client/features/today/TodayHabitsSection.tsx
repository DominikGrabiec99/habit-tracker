import { Link } from '@tanstack/react-router'
import { Button } from '@/client/components/atoms/Button'
import type { TodayHabit } from '@/shared/schemas/today'
import { TodayHabitCard } from './TodayHabitCard'

export function TodayHabitsSection({ items, date, onMore }: { items: TodayHabit[]; date: string; onMore: (habit: TodayHabit) => void }) {
  return (
    <section aria-labelledby="today-habits-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 id="today-habits-title" className="font-display text-lg font-semibold">
          Nawyki
        </h2>
        <Button asChild variant="ghost" className="px-2">
          <Link to="/habits">Wszystkie</Link>
        </Button>
      </div>
      <ul className="grid grid-cols-2 gap-3">
        {items.map((habit) => (
          <li key={habit.id}>
            <TodayHabitCard habit={habit} date={date} onMore={onMore} />
          </li>
        ))}
      </ul>
    </section>
  )
}
