import type { TaskDto } from '@/shared/schemas/tasks'

/** Zadania, które „Skopiuj dzień” faktycznie przeniesie (powtarzalne pojawiają się same). */
export function copyableTasks(tasks: readonly TaskDto[]): TaskDto[] {
  return tasks.filter((t) => t.recurrence === null)
}
