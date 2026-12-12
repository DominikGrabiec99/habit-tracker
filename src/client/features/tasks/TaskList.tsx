import type { TagDto, TaskDto } from '@/shared/schemas/tasks'
import { TaskRow } from './TaskRow'

/** Biała karta z wierszami zadań rozdzielonymi liniami. */
export function TaskList({
  tasks,
  tags,
  onOpen,
  showDate,
  undoToast,
  'aria-label': ariaLabel,
}: {
  tasks: TaskDto[]
  tags: TagDto[]
  onOpen: (task: TaskDto) => void
  showDate?: boolean
  undoToast?: boolean
  'aria-label': string
}) {
  return (
    <ul aria-label={ariaLabel} className="overflow-hidden rounded-card border border-line bg-card">
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} tags={tags} onOpen={onOpen} showDate={showDate} undoToast={undoToast} />
      ))}
    </ul>
  )
}
