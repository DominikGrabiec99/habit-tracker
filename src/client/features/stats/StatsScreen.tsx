import { useQuery } from '@tanstack/react-query'
import { ChartColumn } from 'lucide-react'
import { useState } from 'react'
import { Icon } from '@/client/components/atoms/Icon'
import { ToggleGroup, ToggleGroupItem } from '@/client/components/atoms/ToggleGroup'
import { EmptyState } from '@/client/components/organisms/EmptyState'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { OfflineNotice } from '@/client/components/organisms/OfflineNotice'
import { ScreenHeader } from '@/client/components/organisms/ScreenHeader'
import { useCurrentDay } from '@/client/features/today/useCurrentDay'
import { isApiError } from '@/client/lib/api'
import { useOnline } from '@/client/lib/useOnline'
import { shiftStatsPeriod, statsPeriod, STATS_RANGES, type StatsRange } from '@/shared/stats'
import { PeriodNav } from '@/client/components/molecules/PeriodNav'
import { formatRangeTitle, RANGE_LABEL, RANGE_NAV_LABEL } from './format'
import { statsQueryOptions } from './queries'
import { StatTiles } from './StatTiles'
import { MoodCard, QuantityCard, TopStreaksCard, TrendCard, WeekdayCard } from './StatsCharts'
import { StatsSkeleton } from './StatsSkeleton'

export function StatsScreen() {
  const today = useCurrentDay()
  const online = useOnline()
  const [range, setRange] = useState<StatsRange>('week')
  // Dzień odniesienia: przy zmianie zakresu zostajemy przy tym samym dniu.
  const [anchor, setAnchor] = useState<string | null>(null)
  const anchorDay = anchor ?? today
  const period = statsPeriod(range, anchorDay)
  const isCurrent = period.from === statsPeriod(range, today).from
  const query = useQuery(statsQueryOptions(range, period.from))
  const data = query.data
  const offline = !online || query.fetchStatus === 'paused' || (query.isError && isApiError(query.error) && query.error.isNetwork)

  let body
  if (!data && offline) {
    body = <ErrorState message="Brak połączenia z internetem." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else if (query.isPending) {
    body = <StatsSkeleton />
  } else if (!data) {
    body = <ErrorState message="Nie udało się wczytać statystyk." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else if (!data.hasData) {
    body = (
      <>
        {offline ? <OfflineNotice /> : null}
        <EmptyState
          title="Za mało danych"
          description="Za mało danych — wróć po kilku dniach."
          icon={<Icon icon={ChartColumn} size={24} />}
        />
      </>
    )
  } else {
    body = (
      <>
        {offline ? <OfflineNotice /> : null}
        <StatTiles stats={data} />
        <WeekdayCard stats={data} />
        <TrendCard stats={data} />
        <TopStreaksCard stats={data} />
        {data.quantity.length > 0 ? <QuantityCard stats={data} /> : null}
        <MoodCard stats={data} />
      </>
    )
  }

  return (
    <>
      <ScreenHeader title="Statystyki" />
      <div className="flex flex-col gap-4 pb-4">
        <ToggleGroup type="single" value={range} aria-label="Zakres" onValueChange={(v) => v && setRange(v as StatsRange)}>
          {STATS_RANGES.map((r) => (
            <ToggleGroupItem key={r} value={r}>
              {RANGE_LABEL[r]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <PeriodNav
          title={formatRangeTitle(range, period.from)}
          prevLabel={RANGE_NAV_LABEL[range].prev}
          nextLabel={RANGE_NAV_LABEL[range].next}
          nextDisabled={shiftStatsPeriod(range, period.from, 1).from > today}
          onShift={(delta) => setAnchor(shiftStatsPeriod(range, period.from, delta).from)}
          onCurrent={isCurrent ? undefined : () => setAnchor(null)}
        />
        {body}
      </div>
    </>
  )
}
