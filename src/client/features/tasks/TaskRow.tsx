import { ListChecks, Repeat } from 'lucide-react'
import { Badge } from '@/client/components/atoms/Badge'
import { Checkbox } from '@/client/components/atoms/Checkbox'
import { Icon } from '@/client/components/atoms/Icon'
import { cn } from '@/client/lib/utils'
import type { TagDto, TaskDto } from '@/shared/schemas/tasks'
import { formatSubtasks, formatTaskDate } from './format'
import { useTaskStatusMutation } from './hooks'
import { TagChip } from './TagChip'

export interface TaskRowProps {
  task: TaskDto
  tags: TagDto[]
  onOpen: (task: TaskDto) => void
  /** Pokazuje datę w drugiej linii (lista „Wszystkie”, sekcja „Zaległe”). */
  showDate?: boolean
  /** Toast „Zrobione” z „Cofnij” (gdy odhaczony wiersz znika z widoku). */
  undoToast?: boolean
}

export function TaskRow({ task, tags, onOpen, showDate = false, undoToast = false }: TaskRowProps) {
  const mutation = useTaskStatusMutation(task.id, { undoToast })
  const done = task.status === 'done'
  const high = task.priority === 'high'
  const subtasks = task.subtaskCount.total > 0 ? formatSubtasks(task.subtaskCount.total) : null
  const taskTags = task.tagIds.flatMap((id) => {
    const tag = tags.find((t) => t.id === id)
    return tag ? [tag] : []
  })

  const right = high ? (
    <Badge variant="warning">Pilne</Badge>
  ) : task.startTime ? (
    <span className="text-sm text-muted-foreground tabular-nums">{task.startTime}</span>
  ) : subtasks ? (
    <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
      <Icon icon={ListChecks} size={14} />
      {subtasks}
    </span>
  ) : null

  const subline: string[] = []
  if (showDate && task.date) subline.push(formatTaskDate(task.date))
  if (high && task.startTime) subline.push(task.startTime)
  if (high && subtasks) subline.push(subtasks)

  return (
    <li className="flex min-h-11 items-center gap-3 border-b border-line px-4 last:border-b-0">
      <Checkbox
        className="size-5 after:-inset-3"
        checked={done}
        onCheckedChange={(checked) => mutation.mutate({ status: checked === true ? 'done' : 'todo' })}
        aria-label={`${done ? 'Oznacz jako niezrobione' : 'Oznacz jako zrobione'}: ${task.title}`}
      />
      <button
        type="button"
        onClick={() => onOpen(task)}
        className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-ctl py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className={cn('text-[15px] font-medium break-words', done && 'text-muted-foreground line-through')}>{task.title}</span>
        {subline.length > 0 || taskTags.length > 0 || task.recurrence ? (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            {task.recurrence ? <Icon icon={Repeat} size={12} label="Powtarzane" /> : null}
            {subline.length > 0 ? <span>{subline.join(' · ')}</span> : null}
            {taskTags.map((tag) => (
              <TagChip key={tag.id} tag={tag} />
            ))}
          </span>
        ) : null}
      </button>
      {right}
    </li>
  )
}
