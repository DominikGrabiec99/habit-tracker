import { Link } from '@tanstack/react-router'
import { Copy, ListTodo, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { EmptyState } from '@/client/components/organisms/EmptyState'
import { MoveToTomorrowDialog } from '@/client/features/tasks/MoveToTomorrowDialog'
import { useMoveManyToTomorrow } from '@/client/features/tasks/hooks'
import { TaskList } from '@/client/features/tasks/TaskList'
import { OVERDUE_TODAY_LIMIT } from '@/shared/tasks'
import type { TagDto, TaskDto } from '@/shared/schemas/tasks'

export interface TodayTasksSectionProps {
  items: TaskDto[]
  overdue: TaskDto[]
  tags: TagDto[]
  onOpen: (task: TaskDto) => void
  onAdd: () => void
  onCopyDay: () => void
  /** „dziś” / „jutro” / „ten dzień” — do tekstów; domyślnie dziś. */
  dayLabel?: string
  /** Inny dzień niż dziś: bez zaległych i przenoszenia na jutro. */
  isToday?: boolean
}

export function TodayTasksSection({
  items,
  overdue,
  tags,
  onOpen,
  onAdd,
  onCopyDay,
  dayLabel = 'dziś',
  isToday = true,
}: TodayTasksSectionProps) {
  const move = useMoveManyToTomorrow()
  const [confirm, setConfirm] = useState(false)
  const openCount = [...items, ...overdue].filter((t) => t.status === 'todo').length
  const overdueTruncated = overdue.filter((t) => t.status === 'todo').length >= OVERDUE_TODAY_LIMIT
  const overdueOpen = overdue.some((t) => t.status === 'todo')

  return (
    <section aria-labelledby="today-tasks-title" className="mt-6 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 id="today-tasks-title" className="font-display text-lg font-semibold">
          Zadania
        </h2>
        <div className="flex items-center">
          <Button variant="ghost" size="icon" aria-label="Dodaj zadanie" onClick={onAdd}>
            <Icon icon={Plus} size={20} />
          </Button>
          <Button asChild variant="ghost" className="px-2">
            <Link to="/tasks">Wszystkie</Link>
          </Button>
        </div>
      </div>

      {overdue.length > 0 ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-semibold text-warning">Zaległe</h3>
            {overdueOpen ? (
              <Button variant="ghost" loading={move.isPending} loadingText="Przenoszenie…" onClick={() => move.mutate('overdue')}>
                Na jutro
              </Button>
            ) : null}
          </div>
          <TaskList tasks={overdue} tags={tags} onOpen={onOpen} showDate aria-label="Zaległe zadania" />
        </div>
      ) : null}

      {items.length > 0 ? (
        <TaskList tasks={items} tags={tags} onOpen={onOpen} aria-label={`Zadania na ${dayLabel}`} />
      ) : overdue.length === 0 ? (
        <EmptyState
          title={`Brak zadań na ${dayLabel}`}
          description="Dodaj zadanie, żeby zaplanować dzień."
          icon={<Icon icon={ListTodo} size={24} />}
          action={<Button onClick={onAdd}>Dodaj zadanie</Button>}
        />
      ) : null}

      {openCount > 0 && isToday ? (
        <Button variant="outline" className="w-full" onClick={() => setConfirm(true)}>
          Przenieś niezrobione na jutro
        </Button>
      ) : null}
      {items.length > 0 ? (
        <Button variant="outline" className="w-full" onClick={onCopyDay}>
          <Icon icon={Copy} size={18} />
          Skopiuj dzień
        </Button>
      ) : null}
      <MoveToTomorrowDialog
        count={openCount}
        atLeast={overdueTruncated}
        open={confirm}
        onOpenChange={setConfirm}
        pending={move.isPending}
        onConfirm={() => move.mutate('today_and_overdue', { onSettled: () => setConfirm(false) })}
      />
    </section>
  )
}
