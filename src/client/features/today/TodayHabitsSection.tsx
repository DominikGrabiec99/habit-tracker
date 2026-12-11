import { Link } from '@tanstack/react-router'
import type { TodayHabit } from '@/shared/schemas/today'
import { TodayHabitCard } from './TodayHabitCard'

export function TodayHabitsSection({ items, date, onMore }: { items: TodayHabit[]; date: string; onMore: (habit: TodayHabit) => void }) {
  return (
    <section aria-labelledby="today-habits-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 id="today-habits-title" className="font-display text-lg font-semibold">
          Nawyki
        </h2>
        <Link to="/habits" className="inline-flex min-h-11 items-center rounded-ctl px-2 text-[15px] font-semibold text-accent-dark hover:bg-accent-light">
          Wszystkie
        </Link>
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
