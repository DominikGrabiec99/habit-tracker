import { ArrowDown, ArrowUp, Minus } from 'lucide-react'
import { Icon } from '@/client/components/atoms/Icon'
import { pluralPl } from '@/shared/plural'
import { cn } from '@/client/lib/utils'
import type { StatsResponse } from '@/shared/schemas/stats'
import { formatDecimal, formatDelta } from './format'

function Tile({ value, label, children, className }: { value: string; label: string; children?: React.ReactNode; className?: string }) {
  return (
    <li className={cn('flex min-h-[116px] flex-col gap-1 rounded-card border border-line bg-card p-4', className)}>
      <p className="font-display text-[28px] font-bold leading-none tabular-nums">{value}</p>
      <p className="text-[15px] font-medium">{label}</p>
      {children}
    </li>
  )
}

/** Kafle 2×2: realizacja z deltą, zadania, najdłuższa seria, nastrój. */
export function StatTiles({ stats }: { stats: StatsResponse }) {
  const { habits, tasks, streaks, mood, range } = stats
  const delta = formatDelta(habits.delta, range)
  const longest = streaks[0]
  return (
    <ul aria-label="Podsumowanie okresu" className="grid grid-cols-2 gap-3">
      <Tile value={habits.rate === null ? '—' : `${habits.rate}%`} label="realizacja nawyków">
        {delta ? (
          <p className={cn('flex items-start gap-1 text-sm', (habits.delta ?? 0) < 0 ? 'text-warning' : 'text-accent-dark')}>
            <Icon
              icon={(habits.delta ?? 0) > 0 ? ArrowUp : (habits.delta ?? 0) < 0 ? ArrowDown : Minus}
              size={14}
              className="mt-0.5 shrink-0"
            />
            <span>{delta}</span>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Brak danych do porównania</p>
        )}
      </Tile>
      <Tile value={String(tasks.done)} label={pluralPl(tasks.done, 'zadanie zrobione', 'zadania zrobione', 'zadań zrobionych')}>
        <p className="text-sm text-muted-foreground">
          {tasks.onTime} na czas · {tasks.late} po terminie
        </p>
      </Tile>
      <Tile
        value={longest ? String(longest.length) : '—'}
        label={
          longest
            ? `${pluralPl(longest.length, longest.unit === 'days' ? 'dzień' : 'tydzień', longest.unit === 'days' ? 'dni' : 'tygodnie', longest.unit === 'days' ? 'dni' : 'tygodni')} najdłuższa seria`
            : 'najdłuższa seria'
        }
      >
        <p className="text-sm text-muted-foreground">{longest ? `${longest.name} · w ostatnim roku` : 'Brak serii'}</p>
      </Tile>
      <Tile value={mood.avgMood === null ? '—' : formatDecimal(mood.avgMood)} label="średni nastrój">
        <p className="text-sm text-muted-foreground">
          {mood.avgEnergy === null ? 'Brak wpisów w dzienniku' : `energia ${formatDecimal(mood.avgEnergy)}`}
        </p>
      </Tile>
    </ul>
  )
}
