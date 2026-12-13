import { ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { cn } from '@/client/lib/utils'
import type { HabitListItem } from '@/shared/schemas/habits'
import { formatSchedule, formatStreak, formatStreakCount, streakUnitLabel } from './format'
import { HabitIconBadge } from './HabitIconBadge'
import { WeekDots } from './WeekDots'
import { buildWeekDots } from './weekDotsModel'

export interface HabitRowProps {
  habit: HabitListItem
  week: { start: string; today: string }
  selected: boolean
  onSelect: () => void
  reordering?: boolean
  canMoveUp?: boolean
  canMoveDown?: boolean
  onMove?: (direction: -1 | 1) => void
}

export function HabitRow({ habit, week, selected, onSelect, reordering, canMoveUp, canMoveDown, onMove }: HabitRowProps) {
  const dots = buildWeekDots({
    weekStart: week.start,
    today: week.today,
    startDate: habit.startDate,
    schedule: habit.schedule,
    logs: habit.weekLogs,
  })
  const perWeek = habit.schedule.type === 'per_week' ? habit.schedule.times : null
  return (
    <li className="flex items-stretch gap-2">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={cn(
          'flex min-h-[64px] min-w-0 flex-1 items-center gap-3 rounded-card border bg-card p-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
          selected ? 'border-primary' : 'border-line',
        )}
      >
        <HabitIconBadge icon={habit.icon} color={habit.color} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{habit.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{formatSchedule(habit.schedule, habit.reminderTime)}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1.5">
          {perWeek !== null ? (
            <span aria-label={`${habit.weekDone} z ${perWeek} w tym tygodniu`} className="font-display text-base font-semibold leading-none">
              {habit.weekDone}/{perWeek}
            </span>
          ) : (
            <span
              aria-label={`seria ${formatStreak(habit.currentStreak, 'days', habit.currentStreakCapped)}`}
              className="flex items-baseline gap-1 leading-none"
            >
              <span className="font-display text-base font-semibold">
                {formatStreakCount(habit.currentStreak, habit.currentStreakCapped)}
              </span>
              <span aria-hidden="true" className="text-[11px] text-muted-foreground">
                {streakUnitLabel(habit.currentStreakCapped ? 2 : habit.currentStreak)}
              </span>
            </span>
          )}
          <WeekDots dots={dots} />
        </span>
      </button>
      {reordering ? (
        <span className="flex shrink-0 flex-col justify-center">
          <Button variant="ghost" size="icon" aria-label={`Przenieś w górę: ${habit.name}`} disabled={!canMoveUp} onClick={() => onMove?.(-1)}>
            <Icon icon={ChevronUp} size={20} />
          </Button>
          <Button variant="ghost" size="icon" aria-label={`Przenieś w dół: ${habit.name}`} disabled={!canMoveDown} onClick={() => onMove?.(1)}>
            <Icon icon={ChevronDown} size={20} />
          </Button>
        </span>
      ) : null}
    </li>
  )
}
