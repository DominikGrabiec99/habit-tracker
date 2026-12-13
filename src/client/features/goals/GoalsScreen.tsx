import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Plus, Target } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { ToggleGroup, ToggleGroupItem } from '@/client/components/atoms/ToggleGroup'
import { EmptyState } from '@/client/components/organisms/EmptyState'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { OfflineNotice } from '@/client/components/organisms/OfflineNotice'
import { ScreenHeader } from '@/client/components/organisms/ScreenHeader'
import { useCurrentDay } from '@/client/features/today/useCurrentDay'
import { isApiError } from '@/client/lib/api'
import { useOnline } from '@/client/lib/useOnline'
import { periodStartFor, shiftPeriod } from '@/shared/goals'
import type { GoalDto, GoalPeriod } from '@/shared/schemas/goals'
import { GoalCard } from './GoalCard'
import { GoalFormSheet } from './GoalFormSheet'
import { GoalsSkeleton } from './GoalsSkeleton'
import { PeriodNav } from '@/client/components/molecules/PeriodNav'
import { formatPeriodTitle, PERIOD_LABEL, PERIOD_NAV_LABEL } from './format'
import { ParentGoalCard } from './ParentGoalCard'
import { goalsQueryOptions } from './queries'

const EMPTY_TEXT: Record<GoalPeriod, string> = {
  month: 'Nie masz celów na ten miesiąc',
  week: 'Nie masz celów na ten tydzień',
  day: 'Nie masz celów na ten dzień',
}

export function GoalsScreen() {
  const today = useCurrentDay()
  const online = useOnline()
  const [period, setPeriod] = useState<GoalPeriod>('week')
  // Dzień odniesienia: przy zmianie okresu zostajemy przy tym samym dniu.
  const [anchor, setAnchor] = useState<string | null>(null)
  const anchorDay = anchor ?? today
  const start = periodStartFor(period, anchorDay)
  const query = useQuery(goalsQueryOptions(period, start))
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<GoalDto | undefined>(undefined)

  const openCreate = () => {
    setEditing(undefined)
    setFormOpen(true)
  }
  const openEdit = (goal: GoalDto) => {
    setEditing(goal)
    setFormOpen(true)
  }

  const data = query.data
  const offline = !online || query.fetchStatus === 'paused' || (query.isError && isApiError(query.error) && query.error.isNetwork)
  const isCurrent = start === periodStartFor(period, today)

  let body
  if (!data && offline) {
    body = <ErrorState message="Brak połączenia z internetem." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else if (query.isPending) {
    body = <GoalsSkeleton />
  } else if (!data) {
    body = <ErrorState message="Nie udało się wczytać celów." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else {
    body = (
      <>
        {offline ? <OfflineNotice /> : null}
        {data.parents.map((parent) => (
          <ParentGoalCard key={parent.id} goal={parent} onOpen={openEdit} />
        ))}
        {data.items.length > 0 ? (
          <ul aria-label="Cele okresu" className="flex flex-col gap-3">
            {data.items.map((goal) => (
              <GoalCard key={goal.id} goal={goal} onOpen={openEdit} />
            ))}
          </ul>
        ) : (
          <EmptyState
            title={EMPTY_TEXT[period]}
            description="Dodaj pierwszy cel i sprawdzaj, jak postępuje."
            icon={<Icon icon={Target} size={24} />}
            action={<Button onClick={openCreate}>Dodaj cel</Button>}
          />
        )}
        {data.truncated ? <p className="text-sm text-muted-foreground">Pokazano pierwsze 100 celów tego okresu.</p> : null}
      </>
    )
  }

  return (
    <>
      <ScreenHeader
        title="Cele"
        action={
          <Button size="icon" aria-label="Dodaj cel" onClick={openCreate}>
            <Icon icon={Plus} size={20} />
          </Button>
        }
      />
      <div className="flex flex-col gap-4">
        <ToggleGroup type="single" value={period} aria-label="Okres" onValueChange={(v) => v && setPeriod(v as GoalPeriod)}>
          {(['month', 'week', 'day'] as const).map((p) => (
            <ToggleGroupItem key={p} value={p}>
              {PERIOD_LABEL[p]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <PeriodNav
          title={formatPeriodTitle(period, start)}
          prevLabel={PERIOD_NAV_LABEL[period].prev}
          nextLabel={PERIOD_NAV_LABEL[period].next}
          onShift={(delta) => setAnchor(shiftPeriod(period, start, delta))}
          onCurrent={isCurrent ? undefined : () => setAnchor(null)}
        />
        {body}
        <Button asChild variant="ghost" className="self-center">
          <Link to="/more">Wróć do Więcej</Link>
        </Button>
      </div>
      <GoalFormSheet open={formOpen} onOpenChange={setFormOpen} goal={editing} period={period} anchorDay={anchorDay} />
    </>
  )
}
