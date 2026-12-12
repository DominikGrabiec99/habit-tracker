import { Checkbox } from '@/client/components/atoms/Checkbox'
import { Badge } from '@/client/components/atoms/Badge'
import { cn } from '@/client/lib/utils'
import { formatTaskDate } from '@/client/features/tasks/format'
import type { MilestoneDto } from '@/shared/schemas/projects'
import { isMilestoneOverdue } from './format'
import { useMilestoneDoneMutation } from './hooks'

function MilestoneRow({ projectId, milestone, today, onOpen }: { projectId: number; milestone: MilestoneDto; today: string; onOpen: (m: MilestoneDto) => void }) {
  const mutation = useMilestoneDoneMutation(projectId, milestone.id)
  const overdue = isMilestoneOverdue(milestone, today)
  return (
    <li className="flex min-h-11 items-center gap-3 border-b border-line px-4 last:border-b-0">
      <Checkbox
        className="size-5 after:-inset-3"
        checked={milestone.done}
        onCheckedChange={(checked) => mutation.mutate({ done: checked === true })}
        aria-label={`${milestone.done ? 'Oznacz jako niezrobiony' : 'Oznacz jako zrobiony'}: ${milestone.title}`}
      />
      <button
        type="button"
        onClick={() => onOpen(milestone)}
        className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-ctl py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className={cn('text-[15px] font-medium break-words', milestone.done && 'text-muted-foreground line-through')}>{milestone.title}</span>
        {milestone.dueDate ? <span className="text-xs text-muted-foreground">{formatTaskDate(milestone.dueDate)}</span> : null}
      </button>
      {overdue ? <Badge variant="warning">Po terminie</Badge> : null}
    </li>
  )
}

export function MilestoneList({ projectId, milestones, today, onOpen }: { projectId: number; milestones: MilestoneDto[]; today: string; onOpen: (m: MilestoneDto) => void }) {
  return (
    <ul aria-label="Kamienie milowe" className="overflow-hidden rounded-card border border-line bg-card">
      {milestones.map((m) => (
        <MilestoneRow key={m.id} projectId={projectId} milestone={m} today={today} onOpen={onOpen} />
      ))}
    </ul>
  )
}
