import { useQuery } from '@tanstack/react-query'
import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { Card } from '@/client/components/molecules/Card'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { isApiError } from '@/client/lib/api'
import type { HabitDto } from '@/shared/schemas/habits'
import { formatSchedule } from './format'
import { buildHeatmap } from './heatmapModel'
import { Heatmap } from './Heatmap'
import { HabitIconBadge } from './HabitIconBadge'
import { HabitStats } from './HabitStats'
import { HabitValuesCard } from './HabitValuesCard'
import { ProgressionNotice } from './ProgressionNotice'
import { habitDetailQueryOptions } from './queries'

export function HabitDetailCard({
  habitId,
  onEdit,
  onDelete,
}: {
  habitId: number
  onEdit: (habit: HabitDto) => void
  onDelete: (habit: HabitDto) => void
}) {
  const query = useQuery(habitDetailQueryOptions(habitId))

  if (query.isPending) return <DetailSkeleton />
  if (query.isError && !query.data) {
    return (
      <Card>
        <ErrorState
          message={isApiError(query.error) && query.error.isNetwork ? 'Brak połączenia z internetem.' : 'Nie udało się wczytać szczegółów nawyku.'}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      </Card>
    )
  }
  const { habit, stats, heatmap, progression } = query.data
  const map = buildHeatmap({ from: heatmap.from, today: heatmap.today, startDate: habit.startDate, schedule: habit.schedule, logs: heatmap.logs })

  return (
    <Card aria-label={`Szczegóły: ${habit.name}`} className="gap-4">
      <div className="flex items-center gap-3">
        <HabitIconBadge icon={habit.icon} color={habit.color} size={44} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-lg font-semibold">{habit.name}</h2>
          <p className="truncate text-sm text-muted-foreground">{formatSchedule(habit.schedule, habit.reminderTime)}</p>
        </div>
      </div>
      <Heatmap heatmap={map} />
      <HabitStats stats={stats} />
      {habit.type === 'quantity' ? (
        <>
          {progression ? (
            <ProgressionNotice habitId={habit.id} habitName={habit.name} unit={habit.unit} suggestedTarget={progression.suggestedTarget} />
          ) : null}
          <HabitValuesCard habitId={habit.id} />
        </>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" aria-label={`Edytuj nawyk ${habit.name}`} onClick={() => onEdit(habit)}>
          <Icon icon={Pencil} size={18} />
          Edytuj
        </Button>
        <Button variant="outline" className="text-destructive hover:text-destructive" aria-label={`Usuń nawyk ${habit.name}`} onClick={() => onDelete(habit)}>
          <Icon icon={Trash2} size={18} />
          Usuń
        </Button>
      </div>
    </Card>
  )
}

function DetailSkeleton() {
  return (
    <Card aria-busy="true" aria-label="Wczytywanie szczegółów nawyku" className="gap-4">
      <div className="flex items-center gap-3">
        <Skeleton className="size-11" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      </div>
      <Skeleton className="h-[130px] w-full" />
      <Skeleton className="h-12 w-full" />
    </Card>
  )
}
