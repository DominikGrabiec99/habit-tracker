import { cn } from '@/client/lib/utils'
import type { TagDto, TaskDto } from '@/shared/schemas/tasks'
import { toneFor } from './colors'
import { dayLabel, dayOfMonth, weekdayAbbr } from './format'

/** „Bez godziny:” — chipy zadań z datą, ale bez godziny (w tygodniu z dniem w chipie). */
export function UntimedRow({
  tasks,
  tags,
  showDay,
  onOpenTask,
}: {
  tasks: TaskDto[]
  tags: TagDto[]
  showDay: boolean
  onOpenTask: (task: TaskDto) => void
}) {
  if (tasks.length === 0) return null
  return (
    <section aria-label="Bez godziny" data-testid="untimed-row" className="flex items-start gap-2">
      <h2 className="shrink-0 pt-3 text-[13px] font-semibold text-muted-foreground">Bez godziny:</h2>
      <ul className={cn('flex min-w-0 flex-1 gap-2 pb-1', showDay ? 'overflow-x-auto' : 'flex-wrap')}>
        {tasks.map((task) => {
          const tone = toneFor(task.tagIds, tags, task.status === 'done')
          const done = task.status === 'done'
          return (
            <li key={task.id} className="shrink-0">
              <button
                type="button"
                aria-label={`${task.title}${task.date ? `, ${dayLabel(task.date)}` : ''}${done ? ', zrobione' : ''}`}
                onClick={() => onOpenTask(task)}
                className={cn(
                  'inline-flex min-h-11 max-w-[220px] items-center gap-1.5 rounded-full border-l-4 px-3 text-[13px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  done && 'line-through',
                )}
                style={{ backgroundColor: tone.background, color: tone.color, borderLeftColor: tone.accent }}
              >
                {showDay && task.date ? (
                  <span className="font-bold">
                    {weekdayAbbr(task.date)} {dayOfMonth(task.date)}
                  </span>
                ) : null}
                <span className="truncate">{task.title}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
