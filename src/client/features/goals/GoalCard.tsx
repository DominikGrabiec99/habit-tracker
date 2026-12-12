import { Checkbox } from '@/client/components/atoms/Checkbox'
import { Progress } from '@/client/components/atoms/Progress'
import { Stepper } from '@/client/components/molecules/Stepper'
import { cn } from '@/client/lib/utils'
import { GOAL_TARGET_MAX } from '@/shared/goals'
import type { GoalDto } from '@/shared/schemas/goals'
import { formatGoalValue, formatNumber, goalHints, progressStep } from './format'
import { useGoalProgressMutation, useGoalStatusMutation } from './hooks'

export interface GoalCardProps {
  goal: GoalDto
  onOpen: (goal: GoalDto) => void
}

/** Biała karta celu: tytuł (otwiera edycję), pasek postępu, dopiski, Stepper (cele ręczne) albo checkbox (cele bez liczb). */
export function GoalCard({ goal, onOpen }: GoalCardProps) {
  const progress = useGoalProgressMutation(goal.id)
  const status = useGoalStatusMutation(goal.id)
  const value = formatGoalValue(goal)
  const hints = goalHints(goal)
  const plain = !goal.measurable
  const manualNumeric = goal.measurable && goal.source === 'manual'
  const step = progressStep(goal.targetValue)
  const change = (next: number) => progress.mutate({ value: Math.min(GOAL_TARGET_MAX, Math.max(0, Math.round(next * 100) / 100)) })

  return (
    <li className="flex flex-col gap-2.5 rounded-card border border-line bg-card p-4">
      <div className="flex items-start gap-3">
        {plain ? (
          <Checkbox
            className="mt-3.5 size-5 after:-inset-3"
            checked={goal.done}
            onCheckedChange={(checked) => status.mutate({ status: checked === true ? 'done' : 'todo' })}
            aria-label={`${goal.done ? 'Oznacz jako niezrobiony' : 'Oznacz jako zrobiony'}: ${goal.title}`}
          />
        ) : null}
        <button
          type="button"
          onClick={() => onOpen(goal)}
          className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-ctl text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <span className={cn('text-base font-semibold break-words', goal.done && plain && 'text-muted-foreground line-through')}>{goal.title}</span>
        </button>
        <span className="min-h-11 pt-2.5 text-[15px] font-semibold text-accent-dark tabular-nums">{goal.progress}%</span>
      </div>
      <Progress value={goal.progress} aria-label={`Postęp celu: ${goal.title}`} className="h-2" />
      {value ? <p className="text-sm text-muted-foreground">{value}</p> : null}
      {hints.map((hint) => (
        <p key={hint} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ))}
      {manualNumeric ? (
        <Stepper
          value={formatNumber(goal.value)}
          onDecrement={() => change(goal.value - step)}
          onIncrement={() => change(goal.value + step)}
          decrementLabel={`Zmniejsz postęp: ${goal.title}`}
          incrementLabel={`Zwiększ postęp: ${goal.title}`}
          decrementDisabled={goal.value <= 0}
        />
      ) : null}
    </li>
  )
}
