import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { Card, CardTitle } from '@/client/components/molecules/Card'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { OfflineNotice } from '@/client/components/organisms/OfflineNotice'
import { ScreenHeader } from '@/client/components/organisms/ScreenHeader'
import { PeriodNav } from '@/client/components/molecules/PeriodNav'
import { formatPeriodTitle, PERIOD_NAV_LABEL } from '@/client/features/goals/format'
import { useCurrentDay } from '@/client/features/today/useCurrentDay'
import { isApiError } from '@/client/lib/api'
import { addDays, startOfWeek } from '@/client/lib/date'
import { useOnline } from '@/client/lib/useOnline'
import { oldestReviewWeek } from '@/shared/schemas/reviews'
import { NextWeekGoals } from './NextWeekGoals'
import { reviewQueryOptions } from './queries'
import { ReviewForm } from './ReviewForm'
import { WeekGoals, WeekNumbers } from './WeekNumbers'

export function ReviewScreen() {
  const today = useCurrentDay()
  const online = useOnline()
  const thisWeek = startOfWeek(today)
  const oldest = oldestReviewWeek(today)
  const [week, setWeek] = useState<string | null>(null)
  const weekStart = week ?? thisWeek
  const query = useQuery(reviewQueryOptions(weekStart))
  const offline = !online || query.fetchStatus === 'paused' || (query.isError && isApiError(query.error) && query.error.isNetwork)
  // Formularz montujemy po świeżym pobraniu — cache z poprzedniego otwarcia mógłby cofnąć zmiany.
  const fresh = query.data !== undefined && query.isFetchedAfterMount

  return (
    <>
      <ScreenHeader title="Przegląd tygodnia" />
      <div className="flex flex-col gap-4 pb-4">
        <PeriodNav
          title={formatPeriodTitle('week', weekStart)}
          prevLabel={PERIOD_NAV_LABEL.week.prev}
          nextLabel={PERIOD_NAV_LABEL.week.next}
          prevDisabled={weekStart <= oldest}
          nextDisabled={weekStart >= thisWeek}
          onShift={(delta) => setWeek(addDays(weekStart, 7 * delta))}
          onCurrent={weekStart === thisWeek ? undefined : () => setWeek(null)}
        />
        {offline ? <OfflineNotice /> : null}
        <Card role="region" aria-labelledby="review-numbers">
          <CardTitle id="review-numbers">Ten tydzień w liczbach</CardTitle>
          <WeekNumbers weekStart={weekStart} />
          <WeekGoals weekStart={weekStart} />
        </Card>
        <Card role="region" aria-labelledby="review-notes">
          <CardTitle id="review-notes">Podsumowanie</CardTitle>
          {fresh ? (
            <ReviewForm key={weekStart} weekStart={weekStart} review={query.data.review} />
          ) : query.isError && !query.isFetching ? (
            <ErrorState
              message={offline ? 'Brak połączenia z internetem.' : 'Nie udało się wczytać przeglądu.'}
              onRetry={() => void query.refetch()}
              retrying={query.isFetching}
            />
          ) : (
            <div role="status" aria-label="Wczytywanie przeglądu" className="flex flex-col gap-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          )}
        </Card>
        <Card role="region" aria-labelledby="review-next">
          <CardTitle id="review-next">Cele na przyszły tydzień</CardTitle>
          <NextWeekGoals nextWeekStart={addDays(weekStart, 7)} />
        </Card>
      </div>
    </>
  )
}
