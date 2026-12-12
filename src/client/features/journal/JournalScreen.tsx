import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { BookOpen, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { EmptyState } from '@/client/components/organisms/EmptyState'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { OfflineNotice } from '@/client/components/organisms/OfflineNotice'
import { ScreenHeader } from '@/client/components/organisms/ScreenHeader'
import { useCurrentDay } from '@/client/features/today/useCurrentDay'
import { isApiError } from '@/client/lib/api'
import { addDays, capitalizeFirst, formatDayLongPl } from '@/client/lib/date'
import { useOnline } from '@/client/lib/useOnline'
import { JOURNAL_EDIT_DAYS } from '@/shared/goals'
import type { JournalEntry } from '@/shared/schemas/journal'
import { formatScores } from './journalForm'
import { JournalSheet } from './JournalSheet'
import { journalListQueryOptions } from './queries'

export function JournalScreen() {
  const today = useCurrentDay()
  const online = useOnline()
  const query = useInfiniteQuery(journalListQueryOptions)
  const [editDate, setEditDate] = useState<string | null>(null)
  const oldestEditable = addDays(today, -JOURNAL_EDIT_DAYS)
  const entries: JournalEntry[] = query.data?.pages.flatMap((p) => p.items) ?? []
  const offline = !online || query.fetchStatus === 'paused' || (query.isError && isApiError(query.error) && query.error.isNetwork)

  let body
  if (!query.data && offline) {
    body = <ErrorState message="Brak połączenia z internetem." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else if (query.isPending) {
    body = (
      <div role="status" aria-label="Wczytywanie dziennika" className="flex flex-col gap-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-card" />
        ))}
      </div>
    )
  } else if (!query.data) {
    body = <ErrorState message="Nie udało się wczytać dziennika." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else if (entries.length === 0) {
    body = (
      <>
        {offline ? <OfflineNotice /> : null}
        <EmptyState
          title="Dziennik jest pusty"
          description="Zapisz nastrój, energię i krótką notatkę — z podsumowania dnia albo od razu tutaj."
          icon={<Icon icon={BookOpen} size={24} />}
          action={<Button onClick={() => setEditDate(today)}>Dodaj wpis z dziś</Button>}
        />
      </>
    )
  } else {
    body = (
      <>
        {offline ? <OfflineNotice /> : null}
        <ul aria-label="Wpisy dziennika" className="flex flex-col gap-3">
          {entries.map((entry) => {
            const editable = entry.date >= oldestEditable && entry.date <= today
            const scores = formatScores(entry)
            return (
              <li key={entry.date} className="flex items-start gap-2 rounded-card border border-line bg-card p-4">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <h2 className="font-display text-base font-semibold">{capitalizeFirst(formatDayLongPl(entry.date))}</h2>
                  {scores ? <p className="text-sm font-medium text-accent-dark">{scores}</p> : null}
                  {entry.note ? <p className="text-[15px] break-words whitespace-pre-line text-foreground">{entry.note}</p> : null}
                </div>
                {editable ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Edytuj wpis: ${formatDayLongPl(entry.date)}`}
                    onClick={() => setEditDate(entry.date)}
                  >
                    <Icon icon={Pencil} size={20} />
                  </Button>
                ) : null}
              </li>
            )
          })}
        </ul>
        {query.hasNextPage ? (
          <Button
            variant="outline"
            className="w-full"
            loading={query.isFetchingNextPage}
            loadingText="Wczytywanie…"
            onClick={() => void query.fetchNextPage()}
          >
            Pokaż starsze
          </Button>
        ) : null}
        {query.isFetchNextPageError ? (
          <p role="alert" className="text-sm text-destructive">
            Nie udało się wczytać starszych wpisów.
          </p>
        ) : null}
      </>
    )
  }

  return (
    <>
      <ScreenHeader
        title="Dziennik"
        action={
          entries.length > 0 ? (
            <Button variant="outline" onClick={() => setEditDate(today)}>
              Wpis z dziś
            </Button>
          ) : undefined
        }
      />
      <div className="flex flex-col gap-4">
        {body}
        <Button asChild variant="ghost" className="self-center">
          <Link to="/more">Wróć do Więcej</Link>
        </Button>
      </div>
      <JournalSheet date={editDate} onClose={() => setEditDate(null)} />
    </>
  )
}
