import { Progress } from '@/client/components/atoms/Progress'
import type { GoalDto } from '@/shared/schemas/goals'
import { formatGoalValue, formatParentEyebrow } from './format'

/** Ciemna karta celu nadrzędnego (cel miesiąca nad tygodniem, cel tygodnia nad dniem). */
export function ParentGoalCard({ goal, onOpen }: { goal: GoalDto; onOpen: (goal: GoalDto) => void }) {
  const value = formatGoalValue(goal)
  return (
    <section aria-label={formatParentEyebrow(goal.period, goal.periodStart)} className="flex flex-col gap-2.5 rounded-card bg-foreground p-4 text-background">
      <p className="text-[13px] font-semibold tracking-wide uppercase opacity-80">{formatParentEyebrow(goal.period, goal.periodStart)}</p>
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => onOpen(goal)}
          className="min-h-11 min-w-0 flex-1 rounded-ctl text-left font-display text-lg leading-snug font-semibold break-words outline-none focus-visible:ring-[3px] focus-visible:ring-background/60"
        >
          {goal.title}
        </button>
        <span className="min-h-11 pt-2 font-display text-lg font-semibold tabular-nums">{goal.progress}%</span>
      </div>
      <Progress value={goal.progress} aria-label={`Postęp celu: ${goal.title}`} className="h-2 bg-background/25" indicatorClassName="bg-background" />
      {value ? <p className="text-sm opacity-80">{value}</p> : null}
    </section>
  )
}
