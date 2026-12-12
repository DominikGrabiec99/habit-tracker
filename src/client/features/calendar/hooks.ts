import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { saveErrorMessage } from '@/client/lib/messages'
import { queryKeys } from '@/client/lib/queryKeys'
import { invalidateTaskData } from '@/client/features/tasks/hooks'
import { tasksApi } from '@/client/features/tasks/api'
import type { CalendarResponse, ScheduleInput } from '@/shared/schemas/calendar'
import type { TaskDto } from '@/shared/schemas/tasks'

/** Czysta funkcja łatania odpowiedzi kalendarza: zmienia termin zadania i zostawia je tylko w pasującym zakresie. */
export function patchSchedule(data: CalendarResponse, id: number, schedule: ScheduleInput): CalendarResponse {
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
    onMutate: async ({ id, schedule }) => {
      await qc.cancelQueries({ queryKey: queryKeys.calendar })
      const previous = snapshot(qc)
      qc.setQueriesData<CalendarResponse>({ queryKey: queryKeys.calendar }, (d) => (d ? patchSchedule(d, id, schedule) : d))
      return { previous }
    },
    onError: (error, _vars, context) => {
      for (const [key, data] of context?.previous ?? []) qc.setQueryData(key, data)
      toast.error(saveErrorMessage(error))
    },
    onSuccess: () => {
      toast.success('Przeniesiono zadanie')
    },
    onSettled: (_data, _error, { id }) => {
      void qc.invalidateQueries({ queryKey: queryKeys.taskDetail(id), refetchType: 'none' })
      if (qc.isMutating({ mutationKey: ['taskSchedule'] }) === 1) void invalidateTaskData(qc)
    },
  })
}
