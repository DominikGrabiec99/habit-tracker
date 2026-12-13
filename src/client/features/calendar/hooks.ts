import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { saveErrorMessage } from '@/client/lib/messages'
import { queryKeys } from '@/client/lib/queryKeys'
import { optimisticMutation } from '@/client/lib/optimisticMutation'
import { invalidateTaskData } from '@/client/features/tasks/hooks'
import { tasksApi } from '@/client/features/tasks/api'
import type { CalendarResponse, ScheduleInput } from '@/shared/schemas/calendar'
import type { TaskDto } from '@/shared/schemas/tasks'

/** Czysta funkcja łatania odpowiedzi kalendarza: zmienia termin zadania i zostawia je tylko w pasującym zakresie. */
function patchSchedule(data: CalendarResponse, id: number, schedule: ScheduleInput): CalendarResponse {
  const current = data.items.find((t) => t.id === id)
  if (!current) return data
  const moved: TaskDto = {
    ...current,
    date: schedule.date,
    startTime: schedule.startTime,
    durationMin: schedule.startTime === null ? null : current.durationMin,
  }
  const inRange = schedule.date >= data.from && schedule.date <= data.to
  return { ...data, items: inRange ? data.items.map((t) => (t.id === id ? moved : t)) : data.items.filter((t) => t.id !== id) }
}

function snapshot(qc: QueryClient) {
  return qc.getQueriesData<CalendarResponse>({ queryKey: queryKeys.calendar })
}

/**
 * Przeciąganie bloku: termin zmienia się natychmiast we wszystkich zbuforowanych zakresach kalendarza,
 * błąd przywraca poprzedni stan i pokazuje toast. Żądania jednego zadania idą po kolei (scope).
 */
export function useRescheduleTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: ['taskSchedule'],
    mutationFn: ({ id, schedule }: { id: number; schedule: ScheduleInput }) => tasksApi.schedule(id, schedule),
    scope: { id: 'task-schedule' },
    ...optimisticMutation<{ id: number; schedule: ScheduleInput }, ReturnType<typeof snapshot>>({
      queryClient: qc,
      mutationKey: ['taskSchedule'],
      cancel: [queryKeys.calendar],
      snapshot: () => snapshot(qc),
      apply: ({ id, schedule }) =>
        qc.setQueriesData<CalendarResponse>({ queryKey: queryKeys.calendar }, (d) => (d ? patchSchedule(d, id, schedule) : d)),
      rollback: (_vars, previous) => {
        for (const [key, data] of previous) qc.setQueryData(key, data)
      },
      errorMessage: saveErrorMessage,
      settled: ({ id }) => void qc.invalidateQueries({ queryKey: queryKeys.taskDetail(id), refetchType: 'none' }),
      invalidate: () => invalidateTaskData(qc, { tags: false }),
    }),
    onSuccess: () => {
      toast.success('Przeniesiono zadanie')
    },
  })
}
