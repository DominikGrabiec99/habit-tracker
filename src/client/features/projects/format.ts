import { formatTaskDate } from '@/client/features/tasks/format'
import { PROJECT_STATUS_LABELS } from '@/shared/projects'
import type { MilestoneDto, ProjectDto } from '@/shared/schemas/projects'

export { PROJECT_STATUS_LABELS }

/** „Termin: pt, 19 gru” albo `null`. */
export function formatDue(day: string | null): string | null {
  return day ? `Termin: ${formatTaskDate(day)}` : null
}

export function isMilestoneOverdue(milestone: Pick<MilestoneDto, 'dueDate' | 'done'>, today: string): boolean {
  return !milestone.done && milestone.dueDate !== null && milestone.dueDate < today
}

/** „3 z 5 zadań” — podpis pod paskiem postępu. */
export function formatProjectCounts(project: Pick<ProjectDto, 'tasksDone' | 'tasksTotal'>): string {
  if (project.tasksTotal === 0) return 'Brak zadań'
  return `${project.tasksDone} z ${project.tasksTotal} ${pluralTasksGenitive(project.tasksTotal)}`
}

function pluralTasksGenitive(total: number): string {
  if (total === 1) return 'zadania'
  return 'zadań'
}
