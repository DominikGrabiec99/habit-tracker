import { useQuery } from '@tanstack/react-query'
import { CalendarPlus, Check } from 'lucide-react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { planDayQueryOptions } from '@/client/features/today/queries'
import { isApiError } from '@/client/lib/api'
import { cn } from '@/client/lib/utils'

/** Top 3 wybranego dnia (widok dnia): lista z planu oraz „Zaplanuj” dla dziś i dni przyszłych. */
export function DayPlan({ day, today, onPlan }: { day: string; today: string; onPlan: () => void }) {
  const query = useQuery(planDayQueryOptions(day))
  const canPlan = day >= today
  const items = query.data?.items ?? []

  return (
    <section aria-labelledby="calendar-top3-title" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 id="calendar-top3-title" className="font-display text-lg font-semibold">
          Top 3
        </h2>
        {canPlan ? (
          <Button variant="outline" onClick={onPlan}>
            <Icon icon={CalendarPlus} size={18} />
            Zaplanuj
          </Button>
        ) : null}
      </div>
      {query.isPending ? (
        <div aria-busy="true" aria-label="Wczytywanie planu dnia" className="flex flex-col gap-2">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      ) : query.isError && !query.data ? (
        <ErrorState
          message={isApiError(query.error) && query.error.isNetwork ? 'Brak połączenia z internetem.' : 'Nie udało się wczytać planu dnia.'}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : items.length === 0 ? (
        <p className="text-[15px] text-muted-foreground">
          {canPlan ? 'Nie wybrano jeszcze Top 3 na ten dzień.' : 'Brak Top 3 tego dnia.'}
        </p>
      ) : (
        <ol aria-label="Top 3 tego dnia" className="flex flex-col gap-2">
          {items.map((item) => (
            <li key={`${item.kind}${item.id}`} className="flex min-h-11 items-center gap-3 rounded-card border border-line bg-card px-3 py-2">
              <span className="w-4 text-center text-sm font-semibold text-muted-foreground tabular-nums" aria-hidden="true">
                {item.position}
              </span>
              <span className={cn('min-w-0 flex-1 text-[15px] break-words', item.done && 'text-muted-foreground line-through')}>{item.title}</span>
              {item.done ? <Icon icon={Check} size={18} label="Zrobione" /> : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
