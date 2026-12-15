import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { EmptyState } from '@/client/components/organisms/EmptyState'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { OfflineNotice } from '@/client/components/organisms/OfflineNotice'
import { Fab } from '@/client/components/organisms/Fab'
import { ScreenHeader } from '@/client/components/organisms/ScreenHeader'
import { DeleteHabitDialog } from '@/client/features/habits/DeleteHabitDialog'
import { EditHabitSheet } from '@/client/features/habits/EditHabitSheet'
import { HabitFormSheet } from '@/client/features/habits/HabitFormSheet'
import { habitsListQueryOptions } from '@/client/features/habits/queries'
import { AddTaskFlow } from '@/client/features/tasks/AddTaskFlow'
import { CopyDaySheet } from '@/client/features/tasks/CopyDaySheet'
import { copyableTasks } from '@/client/features/tasks/copyDay'
import { TaskSheet } from '@/client/features/tasks/TaskSheet'
import { isApiError } from '@/client/lib/api'
import { useOnline } from '@/client/lib/useOnline'
import { addDays, formatDayLongPl, capitalizeFirst } from '@/client/lib/date'
import type { TodayHabit } from '@/shared/schemas/today'
import { AddMenuSheet } from './AddMenuSheet'
import { computeDayProgress } from './dayProgressModel'
import { DayGoalsSection } from './DayGoalsSection'
import { DaySummarySheet } from './DaySummarySheet'
import { PlanSheet } from './PlanSheet'
import { TopThreeSection } from './TopThreeSection'
import { DayProgress } from './DayProgress'
import { HabitLogSheet } from './HabitLogSheet'
import { todayQueryOptions } from './queries'
import { TodayHabitsSection } from './TodayHabitsSection'
import { TodayTasksSection } from './TodayTasksSection'
import { TodaySkeleton } from './TodaySkeleton'
import { useCurrentDay } from './useCurrentDay'

export function TodayScreen() {
  const currentDay = useCurrentDay()
  const online = useOnline()
  const query = useQuery(todayQueryOptions)
  const [formOpen, setFormOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [moreHabitId, setMoreHabitId] = useState<number | null>(null)
  const [editHabitId, setEditHabitId] = useState<number | null>(null)
  const [deleteHabit, setDeleteHabit] = useState<{ id: number; name: string } | null>(null)
  const [addTaskOpen, setAddTaskOpen] = useState(false)
  const [openTaskId, setOpenTaskId] = useState<number | null>(null)
  const [planOpen, setPlanOpen] = useState(false)
  const [planDate, setPlanDate] = useState<string | undefined>()
  const [copyOpen, setCopyOpen] = useState(false)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const wantsSummary = useSearch({ strict: false, select: (s) => s['summary'] === 1 })
  const navigate = useNavigate()

  const data = query.data

  // Wejście z powiadomienia (?summary=1): podsumowanie otwiera się, gdy dane są gotowe; zamknięcie czyści adres.
  const summaryShown = summaryOpen || (wantsSummary && data !== undefined)
  const onSummaryOpenChange = (open: boolean) => {
    setSummaryOpen(open)
    if (!open && wantsSummary) void navigate({ to: '/today', search: {}, replace: true })
  }
  const date = data?.date ?? currentDay
  const moreHabit: TodayHabit | null = data?.habits.items.find((h) => h.id === moreHabitId) ?? null

  // networkMode 'online' pauzuje zapytania offline (fetchStatus 'paused') — nie ma wtedy błędu sieci.
  const offline = !online || query.fetchStatus === 'paused' || (query.isError && isApiError(query.error) && query.error.isNetwork)

  let body
  if (!data && offline) {
    body = <ErrorState message="Brak połączenia z internetem." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else if (query.isPending) {
    body = <TodaySkeleton />
  } else if (!data) {
    body = (
      <ErrorState
        message={isApiError(query.error) && query.error.isNetwork ? 'Brak połączenia z internetem.' : 'Nie udało się wczytać ekranu Dziś.'}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    )
  } else {
    const items = data.habits.items
    body = (
      <>
        {offline ? <OfflineNotice /> : null}
        <DayProgress progress={computeDayProgress(data)} />
        <TopThreeSection
          items={data.plan.items}
          onPlan={() => {
            setPlanDate(undefined)
            setPlanOpen(true)
          }}
          onPlanTomorrow={() => {
            setPlanDate(addDays(data.date, 1))
            setPlanOpen(true)
          }}
        />
        {items.length > 0 ? (
          <TodayHabitsSection items={items} date={date} onMore={(h) => setMoreHabitId(h.id)} onAdd={() => setFormOpen(true)} />
        ) : (
          <NoHabitsToday onAdd={() => setFormOpen(true)} />
        )}
        <DayGoalsSection goals={data.goals.items} />
        <TodayTasksSection
          items={data.tasks.items}
          overdue={data.tasks.overdue}
          tags={data.tasks.tags}
          onOpen={(task) => setOpenTaskId(task.id)}
          onAdd={() => setAddTaskOpen(true)}
          onCopyDay={() => setCopyOpen(true)}
        />
      </>
    )
  }

  return (
    <>
      <ScreenHeader
        eyebrow={capitalizeFirst(formatDayLongPl(date))}
        title="Dziś"
        action={
          data ? (
            <Button variant="outline" className="mt-1" onClick={() => setSummaryOpen(true)}>
              Podsumuj dzień
            </Button>
          ) : undefined
        }
      />
      {body}
      <HabitLogSheet
        habit={moreHabit}
        date={date}
        onClose={() => setMoreHabitId(null)}
        onEdit={(h) => setEditHabitId(h.id)}
        onDelete={(h) => setDeleteHabit({ id: h.id, name: h.name })}
      />
      <EditHabitSheet habitId={editHabitId} onClose={() => setEditHabitId(null)} />
      <DeleteHabitDialog habit={deleteHabit} onOpenChange={(open) => !open && setDeleteHabit(null)} />
      <HabitFormSheet open={formOpen} onOpenChange={setFormOpen} />
      <Fab label="Dodaj" onClick={() => setMenuOpen(true)} />
      <AddMenuSheet
        open={menuOpen}
        onOpenChange={setMenuOpen}
        onPick={(kind) => {
          setMenuOpen(false)
          if (kind === 'task') setAddTaskOpen(true)
          else setFormOpen(true)
        }}
      />
      <AddTaskFlow open={addTaskOpen} onOpenChange={setAddTaskOpen} />
      <CopyDaySheet open={copyOpen} onOpenChange={setCopyOpen} from={date} count={copyableTasks(data?.tasks.items ?? []).length} />
      <PlanSheet open={planOpen} onOpenChange={setPlanOpen} initialDate={planDate} />
      {data ? <DaySummarySheet open={summaryShown} onOpenChange={onSummaryOpenChange} today={data} /> : null}
      <TaskSheet open={openTaskId !== null} onOpenChange={(o) => !o && setOpenTaskId(null)} taskId={openTaskId ?? undefined} />
    </>
  )
}

/** Brak nawyków w ogóle vs. nawyki są, ale nic nie jest dziś należne — sprawdza to osobne zapytanie o listę. */
function NoHabitsToday({ onAdd }: { onAdd: () => void }) {
  const list = useQuery(habitsListQueryOptions)
  if (list.isPending) return <TodaySkeleton />
  if (!list.data)
    return <ErrorState message="Nie udało się wczytać nawyków." onRetry={() => void list.refetch()} retrying={list.isFetching} />
  if (list.data.active.length > 0) {
    return (
      <EmptyState
        title="Na dziś nie masz nawyków"
        description="Wszystkie nawyki są dziś poza harmonogramem albo już zaliczone w tym tygodniu."
        action={
          <Button asChild variant="ghost">
            <Link to="/habits">Wszystkie nawyki</Link>
          </Button>
        }
      />
    )
  }
  return (
    <EmptyState
      title="Nie masz jeszcze nawyków"
      description="Dodaj pierwszy nawyk i odhaczaj go jednym dotknięciem."
      action={<Button onClick={onAdd}>Dodaj pierwszy nawyk</Button>}
    />
  )
}
