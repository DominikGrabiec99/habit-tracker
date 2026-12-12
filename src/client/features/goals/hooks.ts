import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { queryKeys } from '@/client/lib/queryKeys'
import { saveErrorMessage } from '@/client/lib/messages'
import type { GoalDto, GoalInputRaw, GoalsResponse } from '@/shared/schemas/goals'
import type { TodayResponse } from '@/shared/schemas/today'
import { goalsApi } from './api'

// --- Czyste funkcje łatania cache (testowane osobno) ------------------------------------------

function percent(value: number, target: number): number {
  return Math.min(100, Math.max(0, Math.round((value / target) * 100)))
}

/** Ręczna zmiana wartości: przelicza procent i `done` (tylko cele ręczne). */
export function withProgressValue(goal: GoalDto, value: number): GoalDto {
  if (goal.source !== 'manual') return goal
  const progress = goal.status === 'done' ? 100 : goal.targetValue ? percent(value, goal.targetValue) : goal.progress
  return { ...goal, value, progress, done: goal.status === 'done' || (goal.measurable && progress >= 100) }
}

/** Zmiana statusu; przy cofnięciu procent wraca do wyliczonego z wartości (reszta po odświeżeniu z serwera). */
export function withGoalStatus(goal: GoalDto, status: GoalDto['status']): GoalDto {
  if (status === 'done') return { ...goal, status, progress: 100, done: true }
  let progress = goal.childCount > 0 ? goal.progress : 0
  if (goal.measurable && goal.source === 'manual' && goal.targetValue) progress = percent(goal.value, goal.targetValue)
  else if (goal.measurable) progress = goal.progress
  return { ...goal, status, progress, done: goal.measurable && progress >= 100 }
}

export function patchGoalsResponse(data: GoalsResponse, id: number, fn: (goal: GoalDto) => GoalDto): GoalsResponse {
  const map = (items: GoalDto[]) => items.map((g) => (g.id === id ? fn(g) : g))
  return { ...data, items: map(data.items), parents: map(data.parents) }
}

export function patchTodayGoal(data: TodayResponse, id: number, fn: (goal: GoalDto) => GoalDto): TodayResponse {
  const goals = data.goals.items.map((g) => (g.id === id ? fn(g) : g))
  const patched = goals.find((g) => g.id === id)
  const plan = patched
    ? data.plan.items.map((i) => (i.kind === 'goal' && i.id === id ? { ...i, done: patched.status === 'done' } : i))
    : data.plan.items
  return { ...data, goals: { items: goals }, plan: { items: plan } }
}

// --- Cache ----------------------------------------------------------------------------------

export function invalidateGoalData(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: queryKeys.goals }),
    qc.invalidateQueries({ queryKey: queryKeys.today }),
  ])
}

function readGoal(qc: QueryClient, id: number): GoalDto | undefined {
  for (const [, data] of qc.getQueriesData<GoalsResponse>({ queryKey: queryKeys.goalsListAll })) {
    const found = [...(data?.items ?? []), ...(data?.parents ?? [])].find((g) => g.id === id)
    if (found) return found
  }
  return qc.getQueryData<TodayResponse>(queryKeys.today)?.goals.items.find((g) => g.id === id)
}

function patchGoalEverywhere(qc: QueryClient, id: number, fn: (goal: GoalDto) => GoalDto) {
  qc.setQueriesData<GoalsResponse>({ queryKey: queryKeys.goalsListAll }, (d) => (d ? patchGoalsResponse(d, id, fn) : d))
  qc.setQueryData<TodayResponse>(queryKeys.today, (d) => (d ? patchTodayGoal(d, id, fn) : d))
}

// --- Mutacje ---------------------------------------------------------------------------------

export function useCreateGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: GoalInputRaw) => goalsApi.create(input),
    onSuccess: async () => {
      await invalidateGoalData(qc)
      toast.success('Dodano cel')
    },
  })
}

export function useUpdateGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: GoalInputRaw }) => goalsApi.update(id, input),
    onSuccess: async (_data, { id }) => {
      void qc.invalidateQueries({ queryKey: queryKeys.goalDetail(id), refetchType: 'none' })
      await invalidateGoalData(qc)
      toast.success('Zapisano zmiany')
    },
  })
}

export function useDeleteGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => goalsApi.remove(id),
    onSuccess: async (_data, id) => {
      qc.removeQueries({ queryKey: queryKeys.goalDetail(id) })
      await Promise.all([invalidateGoalData(qc), qc.invalidateQueries({ queryKey: queryKeys.tasks })])
      toast.success('Usunięto cel')
    },
  })
}

/**
 * Ręczna zmiana postępu (Stepper) z optimistic update; żądania jednego celu idą po kolei,
 * błąd wycofuje wartość (o ile nikt jej w międzyczasie nie zmienił). Po ostatniej mutacji odświeżamy
 * dane, bo zmienia się też postęp celu nadrzędnego.
 */
export function useGoalProgressMutation(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: ['goalProgress'],
    scope: { id: `goal-${id}` },
    mutationFn: ({ value }: { value: number }) => goalsApi.setProgress(id, value),
    onMutate: async ({ value }) => {
      await qc.cancelQueries({ queryKey: queryKeys.goals })
      const previous = readGoal(qc, id)?.value
      patchGoalEverywhere(qc, id, (g) => withProgressValue(g, value))
      return { previous }
    },
    onError: (error, { value }, context) => {
      if (context?.previous !== undefined && readGoal(qc, id)?.value === value) {
        const previous = context.previous
        patchGoalEverywhere(qc, id, (g) => withProgressValue(g, previous))
      }
      toast.error(saveErrorMessage(error))
    },
    onSettled: () => {
      if (qc.isMutating({ mutationKey: ['goalProgress'] }) === 1) void invalidateGoalData(qc)
    },
  })
}

/** Odhaczanie celu (Top 3, cele dnia, lista celów) z optimistic update i wycofaniem przy błędzie. */
export function useGoalStatusMutation(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: ['goalStatus'],
    scope: { id: `goal-${id}` },
    mutationFn: ({ status }: { status: GoalDto['status'] }) => goalsApi.setStatus(id, status),
    onMutate: async ({ status }) => {
      await qc.cancelQueries({ queryKey: queryKeys.goals })
      await qc.cancelQueries({ queryKey: queryKeys.today })
      const previous = readGoal(qc, id)
      patchGoalEverywhere(qc, id, (g) => withGoalStatus(g, status))
      return { previous }
    },
    onError: (error, { status }, context) => {
      if (context?.previous && readGoal(qc, id)?.status === status) {
        const previous = context.previous
        patchGoalEverywhere(qc, id, () => previous)
      }
      toast.error(saveErrorMessage(error))
    },
    onSettled: () => {
      if (qc.isMutating({ mutationKey: ['goalStatus'] }) === 1) void invalidateGoalData(qc)
    },
  })
}
