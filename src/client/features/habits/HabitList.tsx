import { Button } from '@/client/components/atoms/Button'
import type { HabitsListResponse } from '@/shared/schemas/habits'
import { HabitRow } from './HabitRow'

const LEGEND = [
  { label: 'Zrobione', className: 'bg-primary' },
  { label: 'Pominięte', className: 'border-[1.5px] border-dot-outline' },
  { label: 'Dzień wolny', className: 'bg-freeze' },
  { label: 'Przyszłe', className: 'border-[1.5px] border-dashed border-dot-outline' },
] as const

export interface HabitListProps {
  data: HabitsListResponse
  selectedId: number | null
  onSelect: (id: number) => void
  reordering: boolean
  onToggleReordering: () => void
  onMove: (id: number, direction: -1 | 1) => void
}

export function HabitList({ data, selectedId, onSelect, reordering, onToggleReordering, onMove }: HabitListProps) {
  return (
    <section aria-labelledby="habits-list-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 id="habits-list-title" className="font-display text-lg font-semibold">
          Twoje nawyki
        </h2>
        {data.active.length > 1 ? (
          <Button variant="ghost" onClick={onToggleReordering} aria-pressed={reordering}>
            {reordering ? 'Gotowe' : 'Zmień kolejność'}
          </Button>
        ) : null}
      </div>
      <ul className="flex flex-col gap-2">
        {data.active.map((habit, index) => (
          <HabitRow
            key={habit.id}
            habit={habit}
            week={data.week}
            selected={habit.id === selectedId}
            onSelect={() => onSelect(habit.id)}
            reordering={reordering}
            canMoveUp={index > 0}
            canMoveDown={index < data.active.length - 1}
            onMove={(direction) => onMove(habit.id, direction)}
          />
        ))}
      </ul>
      <ul aria-label="Legenda" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {LEGEND.map((item) => (
          <li key={item.label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-3 rounded-full ${item.className}`} />
            {item.label}
          </li>
        ))}
      </ul>
    </section>
  )
}
