import type { QueryClient } from '@tanstack/react-query'
import { patchTodayQueries } from '@/client/lib/todayCache'
import { queryKeys } from '@/client/lib/queryKeys'
import type { CalendarResponse } from '@/shared/schemas/calendar'
import type { TaskDto, TasksBacklogResponse, TasksListResponse } from '@/shared/schemas/tasks'
import type { TodayResponse } from '@/shared/schemas/today'

export interface ScheduleManyVars {
  /** Zadania w stanie sprzed zmiany (bez daty). */
  tasks: TaskDto[]
  date: string | null
}

/** Kolejność dnia jak na serwerze: godzina (brak na końcu), pilne, sort, id. */
function compareDayTasks(a: TaskDto, b: TaskDto): number {
  const byTime = (a.startTime ?? '99').localeCompare(b.startTime ?? '99')
  if (byTime !== 0) return byTime
  if (a.priority !== b.priority) return a.priority === 'high' ? -1 : 1
  return a.sort - b.sort || a.id - b.id
}

function withDate(task: TaskDto, date: string | null): TaskDto {
  return date === null ? { ...task, date, startTime: null, durationMin: null } : { ...task, date }
}

function patchBacklog(data: TasksBacklogResponse, { tasks, date }: ScheduleManyVars): TasksBacklogResponse {
  const ids = new Set(tasks.map((t) => t.id))
  const rest = data.items.filter((t) => !ids.has(t.id))
  return { ...data, items: date === null ? [...tasks.map((t) => withDate(t, null)), ...rest] : rest }
}

function patchTodayDay(data: TodayResponse, { tasks, date }: ScheduleManyVars): TodayResponse {
  const ids = new Set(tasks.map((t) => t.id))
  const items = data.tasks.items.filter((t) => !ids.has(t.id))
  if (date === data.date) items.push(...tasks.map((t) => withDate(t, date)))
  return {
    ...data,
    tasks: { ...data.tasks, items: items.sort(compareDayTasks), overdue: data.tasks.overdue.filter((t) => !ids.has(t.id)) },
  }
}

function patchCalendarRange(data: CalendarResponse, { tasks, date }: ScheduleManyVars): CalendarResponse {
  const ids = new Set(tasks.map((t) => t.id))
  const items = data.items.filter((t) => !ids.has(t.id))
  if (date !== null && date >= data.from && date <= data.to) items.push(...tasks.map((t) => withDate(t, date)))
  return { ...data, items }
}

const AFFECTED = [queryKeys.tasksBacklog, queryKeys.tasksOpen, queryKeys.today, queryKeys.calendar]

export function snapshotScheduled(qc: QueryClient) {
  return AFFECTED.flatMap((queryKey) => qc.getQueriesData({ queryKey }))
}

export function applyScheduled(qc: QueryClient, vars: ScheduleManyVars): void {
  qc.setQueryData<TasksBacklogResponse>(queryKeys.tasksBacklog, (d) => (d ? patchBacklog(d, vars) : d))
  qc.setQueryData<TasksListResponse>(queryKeys.tasksOpen, (d) => {
    if (!d) return d
    const ids = new Set(vars.tasks.map((t) => t.id))
    return { ...d, items: d.items.map((t) => (ids.has(t.id) ? withDate(t, vars.date) : t)) }
  })
  patchTodayQueries(qc, (d) => patchTodayDay(d, vars))
  qc.setQueriesData<CalendarResponse>({ queryKey: queryKeys.calendar }, (d) => (d ? patchCalendarRange(d, vars) : d))
}
