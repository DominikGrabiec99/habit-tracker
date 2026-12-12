import { addDays } from '@/client/lib/date'
import type { TaskDto } from '@/shared/schemas/tasks'

export type TaskSectionKey = 'overdue' | 'today' | 'tomorrow' | 'later' | 'undated'

export interface TaskSection {
  key: TaskSectionKey
  title: string
  items: TaskDto[]
}

const TITLES: Record<TaskSectionKey, string> = {
  overdue: 'Zaległe',
  today: 'Dziś',
  tomorrow: 'Jutro',
  later: 'Później',
  undated: 'Bez daty',
}

/** Dzieli listę otwartych zadań na sekcje (kolejność wewnątrz sekcji zostaje jak z serwera); puste sekcje pomijane. */
export function groupTasks(items: readonly TaskDto[], today: string): TaskSection[] {
  const tomorrow = addDays(today, 1)
  const buckets: Record<TaskSectionKey, TaskDto[]> = { overdue: [], today: [], tomorrow: [], later: [], undated: [] }
  for (const task of items) {
    if (task.date === null) buckets.undated.push(task)
    else if (task.date < today) buckets.overdue.push(task)
    else if (task.date === today) buckets.today.push(task)
    else if (task.date === tomorrow) buckets.tomorrow.push(task)
    else buckets.later.push(task)
  }
  const keys: TaskSectionKey[] = ['overdue', 'today', 'tomorrow', 'later', 'undated']
  return keys.flatMap((key) => (buckets[key].length > 0 ? [{ key, title: TITLES[key], items: buckets[key] }] : []))
}
