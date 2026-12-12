import { useQuery } from '@tanstack/react-query'
import { Progress } from '@/client/components/atoms/Progress'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { formatDecimal } from '@/client/features/stats/format'
import { statsQueryOptions } from '@/client/features/stats/queries'
import { goalsQueryOptions } from '@/client/features/goals/queries'
import { isApiError } from '@/client/lib/api'

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <li className="flex flex-col rounded-ctl bg-background px-3 py-2.5">
      <span className="font-display text-2xl font-bold tabular-nums">{value}</span>
      <span className="text-sm text-muted-foreground">{label}</span>
    </li>
  )
}

/** Liczby tygodnia: nawyki %, zadania zrobione / niezrobione, średni nastrój. */
export function WeekNumbers({ weekStart }: { weekStart: string }) {
  const query = useQuery(statsQueryOptions('week', weekStart))
  if (query.isPending) return <Skeleton role="status" aria-label="Wczytywanie liczb tygodnia" className="h-[150px] w-full rounded-card" />
  if (!query.data) {
    return (
      <ErrorState
        message={isApiError(query.error) && query.error.isNetwork ? 'Brak połączenia z internetem.' : 'Nie udało się wczytać liczb tygodnia.'}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    )
  }
  const { habits, tasks, mood } = query.data
  const noData = habits.rate === null && tasks.done === 0 && tasks.open === 0 && mood.avgMood === null
  if (noData) return <p className="text-[15px] text-muted-foreground">Za mało danych z tego tygodnia — nic jeszcze nie odhaczono.</p>
  return (
    <ul aria-label="Liczby tygodnia" className="grid grid-cols-2 gap-2">
      <Figure value={habits.rate === null ? '—' : `${habits.rate}%`} label="realizacja nawyków" />
      <Figure value={mood.avgMood === null ? '—' : formatDecimal(mood.avgMood)} label="średni nastrój" />
      <Figure value={String(tasks.done)} label="zadania zrobione" />
      <Figure value={String(tasks.open)} label="zadania niezrobione" />
    </ul>
  )
}

/** Cele tygodnia z postępem (tylko odczyt; edycja na ekranie Cele). */
export function WeekGoals({ weekStart }: { weekStart: string }) {
  const query = useQuery(goalsQueryOptions('week', weekStart))
  if (query.isPending) return <Skeleton role="status" aria-label="Wczytywanie celów tygodnia" className="h-[64px] w-full rounded-card" />
  if (!query.data) {
    return <ErrorState message="Nie udało się wczytać celów tygodnia." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  }
  if (query.data.items.length === 0) return <p className="text-[15px] text-muted-foreground">Brak celów na ten tydzień.</p>
  return (
    <ul aria-label="Cele tygodnia" className="flex flex-col gap-3">
      {query.data.items.map((g) => (
        <li key={g.id} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 break-words text-[15px] font-medium">{g.title}</span>
            <span className="font-semibold text-accent-dark tabular-nums">{g.progress}%</span>
          </div>
          <Progress value={g.progress} aria-label={`Postęp celu: ${g.title}`} className="h-2" />
        </li>
      ))}
    </ul>
  )
}
