import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/client/components/atoms/ToggleGroup'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { CardDescription, CardTitle } from '@/client/components/molecules/Card'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { LineChart } from '@/client/components/organisms/LineChart'
import { OfflineNotice } from '@/client/components/organisms/OfflineNotice'
import { isApiError } from '@/client/lib/api'
import { formatDayMonth, formatMonthShort, formatNumber } from '@/client/lib/format'
import { useOnline } from '@/client/lib/useOnline'
import { VALUES_PREV_LABEL, VALUES_RANGE_LABEL, VALUES_RANGES, type ValuesRange } from '@/shared/habitValues'
import type { HabitValuesResponse } from '@/shared/schemas/habits'
import { formatDelta, niceMax } from './format'
import { habitValuesQueryOptions } from './queries'

/** Minimalna liczba dni należnych w okresie, od której pokazujemy wykres i średnią. */
const MIN_DAYS = 3

const shortDay = (day: string) => `${Number(day.slice(8))} ${formatMonthShort(day)}`

function Chart({ data }: { data: HabitValuesResponse }) {
  const unit = data.unit ?? ''
  const weekly = data.range === '12w'
  const withUnit = (v: number) => `${formatNumber(v, 1)}${unit ? ` ${unit}` : ''}`
  const points = data.points.map((p) => ({
    label: weekly ? `tydzień od ${formatDayMonth(p.date)}` : formatDayMonth(p.date),
    value: p.value,
    valueText: withUnit(p.value ?? 0),
  }))
  const max = niceMax(Math.max(data.target ?? 0, ...data.points.map((p) => p.value ?? 0)))
  const tickIdx = weekly ? [0, 3, 6, 9, 11] : [0, 7, 14, 21, 29]
  const title = weekly ? 'Średnia dzienna w tygodniach' : 'Wartości dzienne'
  return (
    <LineChart
      points={points}
      max={max}
      formatAxis={(v) => String(Math.round(v))}
      reference={data.target ? { value: data.target, label: `cel ${withUnit(data.target)}` } : undefined}
      ticks={tickIdx.flatMap((index) => {
        const p = data.points[index]
        return p ? [{ index, label: shortDay(p.date) }] : []
      })}
      ariaLabel={`${title}: ${points.map((p) => `${p.label} ${p.value === null ? 'brak danych' : p.valueText}`).join(', ')}`}
      caption={title}
      labelHeader={weekly ? 'Tydzień' : 'Dzień'}
      valueHeader={weekly ? 'Średnia dzienna' : 'Wartość'}
    />
  )
}

/** Postęp nawyku ilościowego w czasie: wykres z linią celu, średnia dzienna, % dni z celem i zmiana vs poprzedni okres. */
export function HabitValuesCard({ habitId }: { habitId: number }) {
  const [range, setRange] = useState<ValuesRange>('30d')
  const online = useOnline()
  const query = useQuery(habitValuesQueryOptions(habitId, range))
  const data = query.data
  const offline = !online || query.fetchStatus === 'paused' || (query.isError && isApiError(query.error) && query.error.isNetwork)

  let body
  if (!data && offline) {
    body = <ErrorState message="Brak połączenia z internetem." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else if (query.isPending) {
    body = <Skeleton aria-busy="true" aria-label="Wczytywanie wykresu" className="h-[200px] w-full" />
  } else if (!data) {
    body = <ErrorState message="Nie udało się wczytać wykresu." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else if (data.days < MIN_DAYS) {
    body = (
      <>
        {offline ? <OfflineNotice /> : null}
        <CardDescription>Za mało danych — wróć po kilku dniach.</CardDescription>
      </>
    )
  } else {
    const unit = data.unit ?? ''
    const delta = formatDelta(data.delta, unit, VALUES_PREV_LABEL[data.range])
    const items = [
      { label: 'średnia dzienna', value: data.average === null ? '—' : `${formatNumber(data.average, 1)}${unit ? ` ${unit}` : ''}` },
      { label: 'dni z osiągniętym celem', value: data.achievedRate === null ? '—' : `${data.achievedRate}%` },
    ]
    body = (
      <>
        {offline ? <OfflineNotice /> : null}
        <Chart data={data} />
        <dl className="grid grid-cols-2 gap-2 text-center">
          {items.map((item) => (
            <div key={item.label} className="flex flex-col-reverse gap-0.5">
              <dt className="text-xs text-muted-foreground">{item.label}</dt>
              <dd className="font-display text-[20px] font-bold leading-tight">{item.value}</dd>
            </div>
          ))}
        </dl>
        {delta ? <p className="text-center text-sm text-muted-foreground">{delta}</p> : null}
      </>
    )
  }

  return (
    <section aria-labelledby={`habit-values-title-${habitId}`} className="flex flex-col gap-3 border-t border-line pt-3">
      <CardTitle id={`habit-values-title-${habitId}`}>Postęp w czasie</CardTitle>
      <ToggleGroup type="single" value={range} aria-label="Zakres wykresu postępu" onValueChange={(v) => v && setRange(v as ValuesRange)}>
        {VALUES_RANGES.map((r) => (
          <ToggleGroupItem key={r} value={r}>
            {VALUES_RANGE_LABEL[r]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {body}
    </section>
  )
}
