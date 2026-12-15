import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { useState } from 'react'
import { dismissProgression, isProgressionDismissed } from '@/client/features/habits/progression'
import { ProgressionNotice } from '@/client/features/habits/ProgressionNotice'
import type { TodayHabit } from '@/shared/schemas/today'
import { TodayHabitCard } from './TodayHabitCard'

interface TodayHabitsSectionProps {
  items: TodayHabit[]
  date: string
  /** Przyszły dzień: karty tylko do podglądu. */
  readOnly?: boolean
  onMore: (habit: TodayHabit) => void
  onAdd: () => void
}

export function TodayHabitsSection({ items, date, readOnly, onMore, onAdd }: TodayHabitsSectionProps) {
  const [, setDismissals] = useState(0)
  // Jedna dyskretna propozycja naraz (pierwszy nawyk, którego propozycja nie została zamknięta).
  const suggestion = items.find((h) => h.progression && !isProgressionDismissed(h.id, date))
  return (
    <section aria-labelledby="today-habits-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 id="today-habits-title" className="font-display text-lg font-semibold">
          Nawyki
        </h2>
        <div className="flex items-center">
          <Button variant="ghost" size="icon" aria-label="Dodaj nawyk" onClick={onAdd}>
            <Icon icon={Plus} size={20} />
          </Button>
          <Button asChild variant="ghost" className="px-2">
            <Link to="/habits">Wszystkie</Link>
          </Button>
        </div>
      </div>
      <ul className="grid grid-cols-2 gap-3">
        {items.map((habit) => (
          <li key={habit.id}>
            <TodayHabitCard habit={habit} date={date} readOnly={readOnly} onMore={onMore} />
          </li>
        ))}
      </ul>
      {suggestion?.progression ? (
        <ProgressionNotice
          habitId={suggestion.id}
          habitName={suggestion.name}
          unit={suggestion.unit}
          suggestedTarget={suggestion.progression.suggestedTarget}
          onDismiss={() => {
            dismissProgression(suggestion.id, date)
            setDismissals((n) => n + 1)
          }}
        />
      ) : null}
    </section>
  )
}
