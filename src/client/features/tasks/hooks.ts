import { useMutation, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { queryKeys } from '@/client/lib/queryKeys'
import { findInTodayQueries, patchTodayQueries } from '@/client/lib/todayCache'
import { optimisticMutation } from '@/client/lib/optimisticMutation'
import { saveErrorMessage } from '@/client/lib/messages'
import { projectProgress } from '@/shared/projects'
import type { ProjectDetailResponse } from '@/shared/schemas/projects'
import type { TodayResponse } from '@/shared/schemas/today'
import type {
  CopyDayInput,
  MoveScope,
  TagInput,
  TaskDetailDto,
  TaskDto,
  TaskInputRaw,
  TasksDoneResponse,
  TasksListResponse,
} from '@/shared/schemas/tasks'
import { tagsApi, tasksApi } from './api'
import { formatTasks } from './format'
import { applyScheduled, snapshotScheduled, type ScheduleManyVars } from './backlog'

export type TaskStatus = TaskDto['status']
export interface TaskDetailResponse {
  task: TaskDetailDto
}

// --- Czyste funkcje łatania cache (testowane osobno) ------------------------------------------

export function withStatus(task: TaskDto, status: TaskStatus, now: string): TaskDto {
  return { ...task, status, completedAt: status === 'done' ? (task.completedAt ?? now) : null }
}

function mapTask(items: TaskDto[], id: number, fn: (task: TaskDto) => TaskDto): TaskDto[] {
  return items.map((t) => (t.id === id ? fn(t) : t))
}

/** `status` (gdy podany) ustawia też pole `done` wiersza zadania w Top 3. */
export function patchToday(data: TodayResponse, id: number, fn: (task: TaskDto) => TaskDto, status?: TaskStatus): TodayResponse {
  const plan =
    status === undefined
      ? data.plan
      : { items: data.plan.items.map((i) => (i.kind === 'task' && i.id === id ? { ...i, done: status === 'done' } : i)) }
  return { ...data, plan, tasks: { ...data.tasks, items: mapTask(data.tasks.items, id, fn), overdue: mapTask(data.tasks.overdue, id, fn) } }
}

export function patchOpenList(data: TasksListResponse, id: number, fn: (task: TaskDto) => TaskDto): TasksListResponse {
  return { ...data, items: mapTask(data.items, id, fn) }
}

export function patchDonePages(
  data: InfiniteData<TasksDoneResponse, string | null>,
  id: number,
  fn: (task: TaskDto) => TaskDto,
): InfiniteData<TasksDoneResponse, string | null> {
  return { ...data, pages: data.pages.map((p) => ({ ...p, items: mapTask(p.items, id, fn) })) }
}

/** Zadanie w szczegółach projektu: zmienia wiersz i licznik postępu projektu (zrobione / wszystkie). */
function patchProjectDetail(data: ProjectDetailResponse, id: number, fn: (task: TaskDto) => TaskDto): ProjectDetailResponse {
  const before = data.tasks.find((t) => t.id === id)
  if (!before) return data
  const after = fn(before)
  const delta = (after.status === 'done' ? 1 : 0) - (before.status === 'done' ? 1 : 0)
  const tasksDone = Math.min(data.project.tasksTotal, Math.max(0, data.project.tasksDone + delta))
  return {
    ...data,
    tasks: mapTask(data.tasks, id, fn),
    project: { ...data.project, tasksDone, progress: projectProgress(tasksDone, data.project.tasksTotal) },
  }
}

function patchDetail(data: TaskDetailResponse, fn: (task: TaskDto) => TaskDto): TaskDetailResponse {
  return { task: { ...data.task, ...fn(data.task) } }
}

/** Zmienia status podzadania w szczególe rodzica i przelicza licznik `subtaskCount.done`. */
export function setSubtaskStatus(detail: TaskDetailDto, subtaskId: number, status: TaskStatus): TaskDetailDto {
  const subtasks = detail.subtasks.map((s) => (s.id === subtaskId ? { ...s, status } : s))
  return { ...detail, subtasks, subtaskCount: { total: subtasks.length, done: subtasks.filter((s) => s.status === 'done').length } }
}

export function adjustSubtaskDone(task: TaskDto, delta: number): TaskDto {
  const done = Math.min(task.subtaskCount.total, Math.max(0, task.subtaskCount.done + delta))
  return { ...task, subtaskCount: { ...task.subtaskCount, done } }
}

// --- Cache ----------------------------------------------------------------------------------

/** `tags: false` — zmiana, która nie rusza tagów (status, termin): lista tagów nie jest odświeżana. */
export function invalidateTaskData(qc: QueryClient, { tags = true }: { tags?: boolean } = {}) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: queryKeys.tasks }),
    ...(tags ? [qc.invalidateQueries({ queryKey: queryKeys.tags })] : []),
    qc.invalidateQueries({ queryKey: queryKeys.today }),
    // Postęp celów ze źródłem „zadania”.
    qc.invalidateQueries({ queryKey: queryKeys.goals }),
    qc.invalidateQueries({ queryKey: queryKeys.calendar }),
    // Top 3 innych dni (kalendarz) pokazuje stan i tytuły zadań.
    qc.invalidateQueries({ queryKey: queryKeys.plan }),
    // Postęp projektów (zrobione / wszystkie zadania projektu).
    qc.invalidateQueries({ queryKey: queryKeys.projects }),
  ])
}

type DonePages = InfiniteData<TasksDoneResponse, string | null>

/** Łata zadanie we wszystkich zbuforowanych widokach (Dziś, lista, zrobione, szczegół). */
function patchEverywhere(qc: QueryClient, id: number, fn: (task: TaskDto) => TaskDto, status?: TaskStatus) {
  patchTodayQueries(qc, (d) => patchToday(d, id, fn, status))
  qc.setQueryData<TasksListResponse>(queryKeys.tasksOpen, (d) => (d ? patchOpenList(d, id, fn) : d))
  qc.setQueriesData<DonePages>({ queryKey: queryKeys.tasksDoneAll }, (d) => (d ? patchDonePages(d, id, fn) : d))
  qc.setQueryData<TaskDetailResponse>(queryKeys.taskDetail(id), (d) => (d ? patchDetail(d, fn) : d))
  qc.setQueriesData<ProjectDetailResponse>({ queryKey: queryKeys.projectDetailAll }, (d) => (d ? patchProjectDetail(d, id, fn) : d))
}

function readStatus(qc: QueryClient, id: number): TaskStatus | undefined {
  const fromToday = findInTodayQueries(qc, (d) => [...d.tasks.items, ...d.tasks.overdue].find((t) => t.id === id)?.status)
  if (fromToday) return fromToday
  const fromPlan = findInTodayQueries(qc, (d) => {
    const item = d.plan.items.find((i) => i.kind === 'task' && i.id === id)
    return item ? (item.done ? 'done' : 'todo') : undefined
  })
  if (fromPlan) return fromPlan
  const open = qc.getQueryData<TasksListResponse>(queryKeys.tasksOpen)?.items.find((t) => t.id === id)
  if (open) return open.status
  for (const [, data] of qc.getQueriesData<DonePages>({ queryKey: queryKeys.tasksDoneAll })) {
    const found = data?.pages.flatMap((p) => p.items).find((t) => t.id === id)
    if (found) return found.status
  }
  for (const [, data] of qc.getQueriesData<ProjectDetailResponse>({ queryKey: queryKeys.projectDetailAll })) {
    const found = data?.tasks.find((t) => t.id === id)
    if (found) return found.status
  }
  return qc.getQueryData<TaskDetailResponse>(queryKeys.taskDetail(id))?.task.status
}

// --- Mutacje ---------------------------------------------------------------------------------

export function useCreateTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: TaskInputRaw) => tasksApi.create(input),
    onSuccess: async () => {
      await invalidateTaskData(qc)
      toast.success('Dodano zadanie')
    },
  })
}

export function useUpdateTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: TaskInputRaw }) => tasksApi.update(id, input),
    onSuccess: async (_data, { id }) => {
      // Szczegół w cache jest już nieaktualny — następne otwarcie pobierze świeży.
      void qc.invalidateQueries({ queryKey: queryKeys.taskDetail(id), refetchType: 'none' })
      await invalidateTaskData(qc)
      toast.success('Zapisano zmiany')
    },
  })
}

export function useDeleteTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => tasksApi.remove(id),
    onSuccess: async (_data, id) => {
      // removeQueries (nie invalidate): zadania już nie ma, więc ponowne pobranie szczegółu dałoby 404
      // (arkusz pokazałby „Zadanie zostało usunięte”), a w cache nie może zostać nieaktualna kopia.
      // Przy update/move zadanie istnieje — wystarczy oznaczyć szczegół jako nieświeży (invalidate z refetchType 'none').
      qc.removeQueries({ queryKey: queryKeys.taskDetail(id) })
      await invalidateTaskData(qc)
      toast.success('Usunięto zadanie')
    },
  })
}

export function useMoveTaskToTomorrow() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => tasksApi.moveToTomorrow(id),
    onSuccess: async (_data, id) => {
      void qc.invalidateQueries({ queryKey: queryKeys.taskDetail(id), refetchType: 'none' })
      await invalidateTaskData(qc)
      toast.success('Przeniesiono na jutro')
    },
  })
}

/** Kopiowanie dnia: odświeża zadania, kalendarz i plan; komunikat sukcesu pokazuje wywołujący (ma nawigację). */
export function useCopyDay() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: CopyDayInput) => tasksApi.copyDay(input),
    onSuccess: () => invalidateTaskData(qc, { tags: false }),
  })
}

export function useMoveManyToTomorrow() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (scope: MoveScope) => tasksApi.moveManyToTomorrow(scope),
    onSuccess: async ({ moved }) => {
      await invalidateTaskData(qc)
      toast.success(`Przeniesiono ${formatTasks(moved)} na jutro`)
    },
  })
}

/**
 * Planowanie zadań z listy bez daty (i cofnięcie, `date: null`) z optimistic update listy, Dziś, Zadań i kalendarza.
 * `onScheduled` dostaje faktycznie zmienione zadania — serwer pomija np. już zaplanowane gdzie indziej.
 */
export function useScheduleMany(onScheduled?: (result: ScheduleManyVars, undo: () => void) => void) {
  const qc = useQueryClient()
  const mutateRef = useRef<(vars: ScheduleManyVars) => void>(() => undefined)
  const mutation = useMutation({
    mutationKey: ['taskSchedule'],
    scope: { id: 'task-schedule' },
    mutationFn: ({ tasks, date }: ScheduleManyVars) => tasksApi.scheduleMany({ ids: tasks.map((t) => t.id), date }),
    ...optimisticMutation<ScheduleManyVars, ReturnType<typeof snapshotScheduled>>({
      queryClient: qc,
      mutationKey: ['taskSchedule'],
      cancel: [queryKeys.tasks, queryKeys.today, queryKeys.calendar],
      snapshot: () => snapshotScheduled(qc),
      apply: (vars) => applyScheduled(qc, vars),
      rollback: (_vars, previous) => {
        for (const [key, data] of previous) qc.setQueryData(key, data)
      },
      errorMessage: saveErrorMessage,
      settled: ({ tasks }) => {
        for (const t of tasks) void qc.invalidateQueries({ queryKey: queryKeys.taskDetail(t.id), refetchType: 'none' })
      },
      invalidate: () => invalidateTaskData(qc, { tags: false }),
    }),
    onSuccess: ({ ids }, { tasks, date }) => {
      if (date === null) return
      const changed = tasks.filter((t) => ids.includes(t.id))
      onScheduled?.({ tasks: changed, date }, () => mutateRef.current({ tasks: changed, date: null }))
    },
  })
  const { mutate } = mutation
  useEffect(() => {
    mutateRef.current = mutate
  }, [mutate])
  return mutation
}

export function useAddSubtask(taskId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (title: string) => tasksApi.addSubtask(taskId, title),
    onSuccess: () => invalidateTaskData(qc),
  })
}

export function useDeleteSubtask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => tasksApi.remove(id),
    onSuccess: () => invalidateTaskData(qc),
    onError: (error) => toast.error(saveErrorMessage(error)),
  })
}

export function useCreateTag() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: TagInput) => tagsApi.create(input),
    onSuccess: () => invalidateTaskData(qc),
  })
}

/**
 * Odhaczanie zadania z optimistic update: status zmienia się od razu we wszystkich widokach,
 * żądania jednego zadania idą po kolei (scope), a błąd wycofuje zmianę (o ile nikt jej w międzyczasie nie zmienił).
 * Po ostatniej mutacji odświeżamy dane (serwer mógł utworzyć następne wystąpienie serii).
 */
export function useTaskStatusMutation(id: number, options: { undoToast?: boolean } = {}) {
  const qc = useQueryClient()
  const mutateRef = useRef<(vars: { status: TaskStatus }) => void>(() => undefined)
  const mutation = useMutation({
    mutationKey: ['taskStatus'],
    scope: { id: `task-${id}` },
    mutationFn: ({ status }: { status: TaskStatus }) => tasksApi.setStatus(id, status),
    ...optimisticMutation<{ status: TaskStatus }, TaskStatus>({
      queryClient: qc,
      cancel: [queryKeys.tasks, queryKeys.today, queryKeys.projectDetailAll],
      snapshot: () => readStatus(qc, id),
      apply: ({ status }) => patchEverywhere(qc, id, (t) => withStatus(t, status, new Date().toISOString()), status),
      isApplied: ({ status }) => readStatus(qc, id) === status,
      rollback: (_vars, previous) => patchEverywhere(qc, id, (t) => withStatus(t, previous, new Date().toISOString()), previous),
      errorMessage: saveErrorMessage,
      mutationKey: ['taskStatus'],
      invalidate: () => invalidateTaskData(qc, { tags: false }),
    }),
    onSuccess: (_data, { status }) => {
      if (options.undoToast && status === 'done') {
        toast('Zrobione', {
          action: {
            label: 'Cofnij',
            onClick: () => mutateRef.current({ status: 'todo' }),
          },
        })
      }
    },
  })
  // „Cofnij” w toaście wywołuje tę samą mutację (optimistic update, scope, wycofanie błędu).
  const { mutate } = mutation
  useEffect(() => {
    mutateRef.current = mutate
  }, [mutate])
  return mutation
}

/** Odhaczanie podzadania (optimistic na szczególe rodzica i liczniku w listach). */
export function useSubtaskStatusMutation(parentId: number, id: number) {
  const qc = useQueryClient()
  const apply = (status: TaskStatus, delta: number) => {
    qc.setQueryData<TaskDetailResponse>(queryKeys.taskDetail(parentId), (d) => (d ? { task: setSubtaskStatus(d.task, id, status) } : d))
    patchEverywhere(qc, parentId, (t) => adjustSubtaskDone(t, delta))
  }
  return useMutation({
    mutationKey: ['taskStatus'],
    scope: { id: `task-${id}` },
    mutationFn: ({ status }: { status: TaskStatus }) => tasksApi.setStatus(id, status),
    onMutate: async ({ status }) => {
      await qc.cancelQueries({ queryKey: queryKeys.tasks })
      const previous = qc.getQueryData<TaskDetailResponse>(queryKeys.taskDetail(parentId))?.task.subtasks.find((s) => s.id === id)?.status
      if (previous === status) return { previous }
      apply(status, status === 'done' ? 1 : -1)
      return { previous }
    },
    onError: (error, { status }, context) => {
      const current = qc.getQueryData<TaskDetailResponse>(queryKeys.taskDetail(parentId))?.task.subtasks.find((s) => s.id === id)?.status
      if (context?.previous && context.previous !== status && current === status) apply(context.previous, status === 'done' ? -1 : 1)
      toast.error(saveErrorMessage(error))
    },
    onSettled: () => {
      if (qc.isMutating({ mutationKey: ['taskStatus'] }) === 1) void invalidateTaskData(qc, { tags: false })
    },
  })
}
