import { EllipsisVertical, Check, SkipForward, Snowflake } from 'lucide-react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { Progress } from '@/client/components/atoms/Progress'
import { cn } from '@/client/lib/utils'
import type { TodayHabit } from '@/shared/schemas/today'
import { HabitIconBadge } from '@/client/features/habits/HabitIconBadge'
import { formatQuantity, formatStepLabel } from '@/client/features/habits/format'
import { useHabitLogMutation } from '@/client/features/habits/hooks'
import { progressText } from './habitProgress'

const FUTURE_HINT = 'Odhaczysz w tym dniu'

export interface TodayHabitCardProps {
  habit: TodayHabit
  date: string
  /** Przyszły dzień: karta tylko do podglądu (przycisk wyłączony). */
  readOnly?: boolean
  onMore: (habit: TodayHabit) => void
}

function MoreButton({ habit, onMore, light }: { habit: TodayHabit; onMore: (habit: TodayHabit) => void; light?: boolean }) {
  return (
    <button
      type="button"
      aria-label={`Więcej opcji: ${habit.name}`}
      onClick={() => onMore(habit)}
      className={cn(
        'absolute top-0 right-0 flex size-11 items-center justify-center rounded-ctl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        light ? 'text-primary-foreground hover:bg-white/15' : 'text-muted-foreground hover:bg-muted',
      )}
    >
      <Icon icon={EllipsisVertical} size={18} />
    </button>
  )
}

export function TodayHabitCard({ habit, date, readOnly = false, onMore }: TodayHabitCardProps) {
  const mutation = useHabitLogMutation(habit.id)
  const apply = (action: Parameters<typeof mutation.mutate>[0]['action']) => mutation.mutate({ date, action })
  return habit.type === 'quantity' && habit.target ? (
    <QuantityCard habit={habit} readOnly={readOnly} onIncrement={() => apply({ type: 'increment' })} onMore={onMore} />
  ) : (
    <BoolCard habit={habit} date={date} readOnly={readOnly} onToggle={() => apply({ type: 'toggle' })} onMore={onMore} />
  )
}

function BoolCard({
  habit,
  date,
  readOnly,
  onToggle,
  onMore,
}: {
  habit: TodayHabit
  date: string
  readOnly: boolean
  onToggle: () => void
  onMore: (habit: TodayHabit) => void
}) {
  const status = habit.log?.status ?? null
  const done = status === 'done'
  const freeze = status === 'freeze'
  const skipped = status === 'skipped'
  const text = progressText(habit, done, date)
  const label = [
    habit.name,
    text?.replace('Seria: ', 'seria ').replace(' w tym tygodniu', ' w tygodniu'),
    freeze ? 'dzień wolny' : null,
    skipped ? 'pominięte' : null,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <div className="relative">
      <button
        type="button"
        aria-pressed={done}
        aria-label={readOnly ? `${label}, ${FUTURE_HINT.toLowerCase()}` : label}
        title={readOnly ? FUTURE_HINT : undefined}
        disabled={readOnly}
        onClick={onToggle}
        className={cn(
          'flex min-h-[104px] w-full flex-col items-start justify-between gap-3 rounded-card border p-3 text-left outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50',
          done && 'border-primary bg-primary text-primary-foreground',
          freeze && 'border-freeze bg-freeze text-foreground',
          !done && !freeze && 'border-line bg-card text-card-foreground',
        )}
      >
        {done ? (
          <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-ctl bg-white/20">
            <Icon icon={Check} size={22} />
          </span>
        ) : (
          <HabitIconBadge icon={habit.icon} color={habit.color} />
        )}
        <span className="block min-w-0 max-w-full">
          <span className="block truncate text-[15px] font-semibold">{habit.name}</span>
          <span
            className={cn(
              'flex items-center gap-1 text-xs',
              done ? 'text-primary-foreground/90' : 'text-muted-foreground',
              freeze && 'text-foreground',
            )}
          >
            {freeze ? (
              <>
                <Icon icon={Snowflake} size={12} /> Dzień wolny
              </>
            ) : skipped ? (
              <>
                <Icon icon={SkipForward} size={12} /> Pominięte
              </>
            ) : readOnly ? (
              FUTURE_HINT
            ) : (
              (text ?? ' ')
            )}
          </span>
        </span>
      </button>
      <MoreButton habit={habit} onMore={onMore} light={done} />
    </div>
  )
}

function QuantityCard({
  habit,
  readOnly,
  onIncrement,
  onMore,
}: {
  habit: TodayHabit
  readOnly: boolean
  onIncrement: () => void
  onMore: (habit: TodayHabit) => void
}) {
  const target = habit.target ?? 1
  const unit = habit.unit ?? ''
  const step = habit.step ?? 1
  const status = habit.log?.status ?? null
  const value = status === 'done' || status === 'partial' ? (habit.log?.value ?? 0) : 0
  const reached = status === 'done'
  const freeze = status === 'freeze'
  const skipped = status === 'skipped'
  const stepLabel = formatStepLabel(step, unit)
  return (
    <div
      className={cn(
        'relative flex min-h-[104px] flex-col justify-between gap-2 rounded-card border p-3',
        reached ? 'border-primary bg-primary text-primary-foreground' : freeze ? 'border-freeze bg-freeze' : 'border-line bg-card',
      )}
    >
      <div className="pr-8">
        <p className="truncate text-[15px] font-semibold">{habit.name}</p>
        <p
          className={cn(
            'flex items-center gap-1 text-xs',
            reached ? 'text-primary-foreground/90' : freeze ? 'text-foreground' : 'text-muted-foreground',
          )}
        >
          {freeze ? (
            <>
              <Icon icon={Snowflake} size={12} /> Dzień wolny
            </>
          ) : skipped ? (
            <>
              <Icon icon={SkipForward} size={12} /> Pominięte
            </>
          ) : (
            formatQuantity(value, target, unit)
          )}
        </p>
      </div>
      {reached ? null : <Progress value={value} max={target} aria-label={`Postęp: ${habit.name}`} />}
      <Button
        variant={reached ? 'secondary' : 'outline'}
        aria-label={`Dodaj ${stepLabel.slice(1)}: ${habit.name}`}
        onClick={onIncrement}
        disabled={readOnly}
        title={readOnly ? FUTURE_HINT : undefined}
        className="w-full"
      >
        {stepLabel}
      </Button>
      <MoreButton habit={habit} onMore={onMore} light={reached} />
    </div>
  )
}
