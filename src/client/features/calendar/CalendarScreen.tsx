import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Copy } from 'lucide-react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { Fab } from '@/client/components/organisms/Fab'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { OfflineNotice } from '@/client/components/organisms/OfflineNotice'
import { isApiError } from '@/client/lib/api'
import { useOnline } from '@/client/lib/useOnline'
import { useCurrentDay } from '@/client/features/today/useCurrentDay'
import { PlanSheet } from '@/client/features/today/PlanSheet'
import { AddTaskFlow } from '@/client/features/tasks/AddTaskFlow'
import { CopyDaySheet } from '@/client/features/tasks/CopyDaySheet'
import { copyableTasks } from '@/client/features/tasks/copyDay'
import { TaskSheet } from '@/client/features/tasks/TaskSheet'
import type { TaskDto } from '@/shared/schemas/tasks'
import { CalendarHeader } from './CalendarHeader'
import { CalendarSkeleton } from './CalendarSkeleton'
import { DayPlan } from './DayPlan'
import { DayHabits } from './DayHabits'
import { useRescheduleTask } from './hooks'
import { rangeFor, shiftDate, weekDays, type CalendarView } from './layout'
import { MonthGrid } from './MonthGrid'
import { calendarQueryOptions } from './queries'
import { TimeGrid } from './TimeGrid'
import { UntimedRow } from './UntimedRow'

export interface CalendarScreenProps {
  view: CalendarView
  /** Dzień z adresu; brak = dzisiaj. */
  date: string | undefined
  onChange: (next: { view?: CalendarView; date?: string | undefined }, options?: { push?: boolean }) => void
}

interface AddState {
  initial: { date: string; startTime: string | null }
}

const EMPTY_NOTE: Record<CalendarView, string> = {
  day: 'Brak zadań tego dnia. Dotknij siatki, aby dodać zadanie.',
  week: 'Brak zadań w tym tygodniu. Dotknij siatki, aby dodać zadanie.',
  month: 'Brak zadań w tym miesiącu.',
}

export function CalendarScreen({ view, date, onChange }: CalendarScreenProps) {
  const currentDay = useCurrentDay()
  const online = useOnline()
  const day = date ?? currentDay
  const range = useMemo(() => rangeFor(view, day), [view, day])
  const query = useQuery(calendarQueryOptions(range.from, range.to))
  const reschedule = useRescheduleTask()
  const [add, setAdd] = useState<AddState | null>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const [planOpen, setPlanOpen] = useState(false)
  const [copyOpen, setCopyOpen] = useState(false)

  const data = query.data
  const today = data?.today ?? currentDay
  const days = useMemo(() => (view === 'week' ? weekDays(day) : [day]), [view, day])
  const items = useMemo(() => data?.items ?? [], [data])
  const timed = useMemo(() => items.filter((t) => t.startTime !== null), [items])
  const untimed = useMemo(() => items.filter((t) => t.startTime === null), [items])

  const offline = !online || query.fetchStatus === 'paused' || (query.isError && isApiError(query.error) && query.error.isNetwork)
  // Widok dnia: dodajemy na wybrany dzień; tydzień/miesiąc: na dziś, jeśli jest w zakresie.
  const addDay = view !== 'day' && today >= range.from && today <= range.to ? today : day

  const openTask = (task: TaskDto) => setOpenId(task.id)
  const goDay = (target: string) => onChange({ view: 'day', date: target }, { push: true })

  let body
  if (!data && offline) {
    body = <ErrorState message="Brak połączenia z internetem." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else if (query.isPending) {
    body = <CalendarSkeleton />
  } else if (!data) {
    body = <ErrorState message="Nie udało się wczytać kalendarza." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else {
    body = (
      <div className="flex flex-col gap-3">
        {offline ? <OfflineNotice /> : null}
        {items.length === 0 ? <p className="text-[15px] text-muted-foreground">{EMPTY_NOTE[view]}</p> : null}
        {view === 'month' ? (
          <MonthGrid date={day} today={today} tasks={items} onSelectDay={goDay} />
        ) : (
          <>
            <UntimedRow tasks={untimed} tags={data.tags} showDay={view === 'week'} onOpenTask={openTask} />
            <TimeGrid
              key={view}
              days={days}
              tasks={timed}
              tags={data.tags}
              onOpenTask={openTask}
              onEmptyClick={(d, startTime) => setAdd({ initial: { date: d, startTime } })}
              onMoveTask={(task, d, startTime) => reschedule.mutate({ id: task.id, schedule: { date: d, startTime } })}
              onSelectDay={view === 'week' ? goDay : undefined}
            />
            {view === 'day' ? (
              <>
                <DayPlan day={day} today={today} onPlan={() => setPlanOpen(true)} />
                {items.length > 0 ? (
                  <Button variant="outline" className="w-full" onClick={() => setCopyOpen(true)}>
                    <Icon icon={Copy} size={18} />
                    Skopiuj dzień
                  </Button>
                ) : null}
                <DayHabits habits={data.habits} day={day} />
              </>
            ) : null}
          </>
        )}
        {data.truncated ? <p className="text-sm text-muted-foreground">Pokazano pierwsze zadania z tego zakresu.</p> : null}
      </div>
    )
  }

  return (
    <>
      <CalendarHeader
        view={view}
        date={day}
        onShift={(delta) => onChange({ date: shiftDate(view, day, delta) })}
        onToday={() => onChange({ date: undefined })}
        onViewChange={(next) => onChange({ view: next })}
      />
      {body}
      <Fab label="Dodaj zadanie" onClick={() => setAdd({ initial: { date: addDay, startTime: null } })} />
      <AddTaskFlow
        open={add !== null}
        onOpenChange={(o) => !o && setAdd(null)}
        initial={add?.initial}
        // Tylko widok dnia i bez wskazanej godziny (tapnięcie w siatkę = nowe zadanie na tę godzinę).
        backlogDate={view === 'day' && add?.initial.startTime === null ? add.initial.date : undefined}
      />
      {view === 'day' ? <PlanSheet open={planOpen} onOpenChange={setPlanOpen} initialDate={day < today ? today : day} /> : null}
      {view === 'day' ? <CopyDaySheet open={copyOpen} onOpenChange={setCopyOpen} from={day} count={copyableTasks(items).length} /> : null}
      <TaskSheet open={openId !== null} onOpenChange={(o) => !o && setOpenId(null)} taskId={openId ?? undefined} />
    </>
  )
}
