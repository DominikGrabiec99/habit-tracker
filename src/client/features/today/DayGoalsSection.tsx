import { Link } from '@tanstack/react-router'
import { Button } from '@/client/components/atoms/Button'
import { Checkbox } from '@/client/components/atoms/Checkbox'
import { Progress } from '@/client/components/atoms/Progress'
import { formatGoalValue } from '@/client/features/goals/format'
import { useGoalStatusMutation } from '@/client/features/goals/hooks'
import { cn } from '@/client/lib/utils'
import type { GoalDto } from '@/shared/schemas/goals'

/** Cele dnia (jeśli są): proste z checkboxem, liczbowe z paskiem postępu. */
export function DayGoalsSection({ goals }: { goals: GoalDto[] }) {
  if (goals.length === 0) return null
  return (
    <section aria-labelledby="today-goals-title" className="mt-6 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 id="today-goals-title" className="font-display text-lg font-semibold">
          Cele dnia
        </h2>
        <Button asChild variant="ghost" className="px-2">
          <Link to="/goals">Cele</Link>
        </Button>
      </div>
      <ul aria-label="Cele dnia" className="overflow-hidden rounded-card border border-line bg-card">
        {goals.map((goal) => (
          <DayGoalRow key={goal.id} goal={goal} />
        ))}
      </ul>
    </section>
  )
}

function DayGoalRow({ goal }: { goal: GoalDto }) {
  const mutation = useGoalStatusMutation(goal.id)
  const value = formatGoalValue(goal)
  return (
    <li className="flex min-h-11 items-center gap-3 border-b border-line px-4 py-1 last:border-b-0">
      {goal.measurable ? null : (
        <Checkbox
          className="size-5 after:-inset-3"
          checked={goal.done}
          onCheckedChange={(checked) => mutation.mutate({ status: checked === true ? 'done' : 'todo' })}
          aria-label={`${goal.done ? 'Oznacz jako niezrobiony' : 'Oznacz jako zrobiony'}: ${goal.title}`}
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1 py-2">
        <span className={cn('text-[15px] font-medium break-words', goal.done && !goal.measurable && 'text-muted-foreground line-through')}>
          {goal.title}
        </span>
        {goal.measurable ? (
          <>
            <Progress value={goal.progress} aria-label={`Postęp celu: ${goal.title}`} />
            {value ? <span className="text-sm text-muted-foreground">{value}</span> : null}
          </>
        ) : null}
      </div>
    </li>
  )
}
