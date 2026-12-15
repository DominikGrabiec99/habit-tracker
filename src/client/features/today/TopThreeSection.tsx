import { CalendarPlus, ListChecks } from 'lucide-react'
import { Button } from '@/client/components/atoms/Button'
import { Checkbox } from '@/client/components/atoms/Checkbox'
import { Icon } from '@/client/components/atoms/Icon'
import { useGoalStatusMutation } from '@/client/features/goals/hooks'
import { useTaskStatusMutation } from '@/client/features/tasks/hooks'
import { cn } from '@/client/lib/utils'
import type { PlanItemDto } from '@/shared/schemas/plan'

/** Karta „Top 3 na dziś” (białe tło, nagłówek uppercase), odhaczenie zmienia zadanie albo cel. */
export function TopThreeSection({ items, onPlan, onPlanTomorrow }: { items: PlanItemDto[]; onPlan: () => void; onPlanTomorrow: () => void }) {
  return (
    <section aria-labelledby="today-top3-title" className="mb-5 rounded-card border border-line bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="today-top3-title" className="text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">
          Top 3 na dziś
        </h2>
        {items.length > 0 ? (
          <Button variant="ghost" onClick={onPlan}>
            Zmień
          </Button>
        ) : null}
      </div>
      {items.length > 0 ? (
        <ul aria-label="Top 3 na dziś" className="mt-1 flex flex-col">
          {items.map((item) =>
            item.kind === 'task' ? <TaskPlanRow key={`t${item.id}`} item={item} /> : <GoalPlanRow key={`g${item.id}`} item={item} />,
          )}
        </ul>
      ) : (
        <div className="mt-2 flex flex-col items-start gap-3">
          <p className="text-[15px] text-muted-foreground">Wybierz do trzech najważniejszych rzeczy na dziś.</p>
          <Button variant="outline" onClick={onPlan}>
            <Icon icon={ListChecks} size={18} />
            Zaplanuj dzień
          </Button>
        </div>
      )}
      <Button variant="ghost" className="mt-2 -ml-2" onClick={onPlanTomorrow}>
        <Icon icon={CalendarPlus} size={18} />
        Zaplanuj jutro
      </Button>
    </section>
  )
}

function Row({ item, onToggle }: { item: PlanItemDto; onToggle: (done: boolean) => void }) {
  return (
    <li className="flex min-h-11 items-center gap-3 border-b border-line last:border-b-0">
      <span className="w-4 text-center text-sm font-semibold text-muted-foreground tabular-nums" aria-hidden="true">
        {item.position}
      </span>
      <Checkbox
        className="size-5 after:-inset-3"
        checked={item.done}
        onCheckedChange={(checked) => onToggle(checked === true)}
        aria-label={`${item.done ? 'Oznacz jako niezrobione' : 'Oznacz jako zrobione'}: ${item.title}`}
      />
      <span className={cn('min-w-0 flex-1 py-2 text-[15px] font-medium break-words', item.done && 'text-muted-foreground line-through')}>{item.title}</span>
    </li>
  )
}

function TaskPlanRow({ item }: { item: PlanItemDto }) {
  const mutation = useTaskStatusMutation(item.id)
  return <Row item={item} onToggle={(done) => mutation.mutate({ status: done ? 'done' : 'todo' })} />
}

function GoalPlanRow({ item }: { item: PlanItemDto }) {
  const mutation = useGoalStatusMutation(item.id)
  return <Row item={item} onToggle={(done) => mutation.mutate({ status: done ? 'done' : 'todo' })} />
}
