import { BarChart } from '@/client/components/organisms/BarChart'
import { LineChart } from '@/client/components/organisms/LineChart'
import { Card, CardDescription, CardTitle } from '@/client/components/molecules/Card'
import { Progress } from '@/client/components/atoms/Progress'
import { formatNumber, WEEKDAY_SHORT } from '@/client/lib/format'
import { pluralPl } from '@/shared/plural'
import type { StatsResponse } from '@/shared/schemas/stats'
import { averageRate, describeSeries, isBelowAverage, WEEKDAY_NAME, weekdayConclusion } from '@/shared/stats'
import { formatStreak, seriesLabels } from './format'

/** Wykres słupkowy wg dni tygodnia z tytułem-wnioskiem wygenerowanym z danych. */
export function WeekdayCard({ stats }: { stats: StatsResponse }) {
  const rates = stats.weekdays
  const avg = averageRate(rates)
  const conclusion = weekdayConclusion(rates)
  const hasAny = rates.some((r) => r !== null)
  const subtitle = conclusion
    ? conclusion.subtitle
    : hasAny
      ? 'Za mało dni z danymi, by wskazać wniosek.'
      : 'Brak danych o nawykach dziennych w tym okresie.'
  return (
    <Card role="region" aria-labelledby="weekday-title">
      <div className="flex flex-col gap-1">
        <CardTitle id="weekday-title">{conclusion?.title ?? 'Realizacja wg dni tygodnia'}</CardTitle>
        {subtitle ? <CardDescription>{subtitle}</CardDescription> : null}
      </div>
      {hasAny ? (
        <BarChart
          data={rates.map((value, i) => ({
            label: WEEKDAY_SHORT[i] ?? '',
            value,
            valueText: `${value}%`,
            low: isBelowAverage(value, avg),
          }))}
          average={avg}
          averageText={avg === null ? undefined : `średnia ${Math.round(avg)}%`}
          ariaLabel={`Realizacja nawyków wg dni tygodnia: ${describeSeries(
            WEEKDAY_NAME.map((n) => n),
            rates,
          )}`}
          caption="Realizacja nawyków wg dni tygodnia"
          labelHeader="Dzień tygodnia"
          valueHeader="Realizacja"
        />
      ) : null}
      {hasAny ? <p className="text-sm text-muted-foreground">Słupki poniżej średniej są kreskowane na kolor ostrzegawczy.</p> : null}
    </Card>
  )
}

/** Wykres liniowy realizacji w czasie (dni dla tygodnia/miesiąca, tygodnie dla roku). */
export function TrendCard({ stats }: { stats: StatsResponse }) {
  const { labels, ticks } = seriesLabels(stats.range, stats.series.points)
  const values = stats.series.points.map((p) => p.rate)
  const hasAny = values.some((v) => v !== null)
  const title = stats.series.unit === 'day' ? 'Realizacja dzień po dniu' : 'Realizacja tydzień po tygodniu'
  return (
    <Card role="region" aria-labelledby="trend-title">
      <CardTitle id="trend-title">{title}</CardTitle>
      {hasAny ? (
        <LineChart
          points={stats.series.points.map((p, i) => ({
            label: stats.series.unit === 'week' ? `tydzień od ${labels[i] ?? p.date}` : (labels[i] ?? p.date),
            value: p.rate,
            valueText: `${p.rate}%`,
          }))}
          ticks={ticks}
          ariaLabel={`${title}: ${describeSeries(labels, values)}`}
          caption={title}
          labelHeader={stats.series.unit === 'day' ? 'Dzień' : 'Tydzień'}
          valueHeader="Realizacja"
        />
      ) : (
        <CardDescription>Brak dni z nawykami do pokazania na wykresie.</CardDescription>
      )}
    </Card>
  )
}

export function TopStreaksCard({ stats }: { stats: StatsResponse }) {
  return (
    <Card role="region" aria-labelledby="streaks-title">
      <CardTitle id="streaks-title">Najdłuższe serie (w ostatnim roku)</CardTitle>
      {stats.streaks.length === 0 ? (
        <CardDescription>Serie pojawią się, gdy zrobisz nawyk kilka razy z rzędu.</CardDescription>
      ) : (
        <ol className="flex flex-col divide-y divide-line">
          {stats.streaks.map((s, i) => (
            <li key={s.habitId} className="flex min-h-11 items-center justify-between gap-3 py-2">
              <span className="min-w-0 break-words">
                <span className="mr-2 text-muted-foreground tabular-nums">{i + 1}.</span>
                {s.name}
              </span>
              <span className="font-semibold text-accent-dark tabular-nums">{formatStreak(s)}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

export function MoodCard({ stats }: { stats: StatsResponse }) {
  const rows = stats.mood.byMood.filter((m) => m.days > 0)
  return (
    <Card role="region" aria-labelledby="mood-title">
      <CardTitle id="mood-title">Nastrój a realizacja</CardTitle>
      {rows.length === 0 ? (
        <CardDescription>Zapisuj nastrój w dzienniku, a zobaczysz, jak wiąże się z realizacją nawyków.</CardDescription>
      ) : (
        <>
          <CardDescription>Średnia realizacja nawyków w dniach z danym nastrojem (1–5).</CardDescription>
          <ul className="flex flex-col gap-3">
            {rows.map((m) => (
              <li key={m.mood} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2 text-[15px]">
                  <span className="font-medium">Nastrój {m.mood}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {m.avgRate === null ? 'brak danych' : `${m.avgRate}%`} · {m.days} {pluralPl(m.days, 'dzień', 'dni', 'dni')}
                  </span>
                </div>
                <Progress value={m.avgRate ?? 0} aria-label={`Nastrój ${m.mood}: średnia realizacja ${m.avgRate ?? 0}%`} className="h-2" />
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  )
}

/** Nawyki ilościowe: średnia dzienna z dni należnych vs cel w wybranym okresie. */
export function QuantityCard({ stats }: { stats: StatsResponse }) {
  return (
    <Card role="region" aria-labelledby="quantity-title">
      <CardTitle id="quantity-title">Nawyki ilościowe</CardTitle>
      <CardDescription>Średnia dzienna z dni należnych (bez dni wolnych i pominiętych) na tle celu.</CardDescription>
      <ul className="flex flex-col gap-3">
        {stats.quantity.map((q) => {
          const unit = q.unit ? ` ${q.unit}` : ''
          return (
            <li key={q.habitId} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-2 text-[15px]">
                <span className="min-w-0 break-words font-medium">{q.name}</span>
                <span className="text-muted-foreground tabular-nums">
                  {q.average === null ? 'brak danych' : `${formatNumber(q.average, 1)} / ${formatNumber(q.target)}${unit} · ${q.percent}% celu`}
                </span>
              </div>
              <Progress value={Math.min(q.percent ?? 0, 100)} aria-label={`${q.name}: ${q.percent ?? 0}% celu`} className="h-2" />
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
