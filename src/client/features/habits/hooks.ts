import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { isApiError } from '@/client/lib/api'
import { queryKeys } from '@/client/lib/queryKeys'
import {
  findInTodayQueries,
  patchTodayQueries,
  restoreTodayQueries,
  snapshotTodayQueries,
  type TodaySnapshot,
} from '@/client/lib/todayCache'
import { optimisticMutation } from '@/client/lib/optimisticMutation'
import { round3 } from '@/shared/habits'
import type { HabitInput, HabitsListResponse } from '@/shared/schemas/habits'
import type { TodayHabit } from '@/shared/schemas/today'
import { formatNumber } from '@/client/lib/format'
import { habitsApi } from './api'
import { valuesFromHabit, validateHabitForm } from './habitFormModel'

function invalidateHabitData(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: queryKeys.habits }),
    qc.invalidateQueries({ queryKey: queryKeys.today }),
    // Postęp celów ze źródłem „nawyk”.
    qc.invalidateQueries({ queryKey: queryKeys.goals }),
  ])
}

export function useCreateHabit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: HabitInput) => habitsApi.create(input),
    onSuccess: async () => {
      await invalidateHabitData(qc)
      toast.success('Dodano nawyk')
    },
  })
}

export function useUpdateHabit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: HabitInput }) => habitsApi.update(id, input),
    onSuccess: async () => {
      await invalidateHabitData(qc)
      toast.success('Zapisano zmiany')
    },
  })
}

/**
 * Akceptacja propozycji progresji = zwykła zmiana celu przez `PUT /api/habits/:id` (dotyczy kolejnych dni, historia bez
 * przeliczania). Pełne dane nawyku (przypomnienie, kategoria) bierzemy ze świeżych szczegółów, by ich nie zgubić.
 */
export function useRaiseTarget() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, target }: { id: number; target: number }) => {
      const { habit } = await habitsApi.detail(id)
      const result = validateHabitForm({ ...valuesFromHabit(habit), target: String(target) })
      if ('errors' in result) throw new Error('Nieprawidłowy cel.')
      return habitsApi.update(id, result.input)
    },
    onSuccess: async ({ habit }) => {
      await invalidateHabitData(qc)
      toast.success(`Podniesiono cel do ${formatNumber(habit.target ?? 0)} ${habit.unit ?? ''}`.trim())
    },
    onError: (error) =>
      toast.error(
        isApiError(error) && error.isNetwork ? 'Brak połączenia — nie zmieniono celu.' : 'Nie udało się podnieść celu, spróbuj ponownie.',
      ),
  })
}

export function useRestoreHabit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => habitsApi.restore(id),
    onSuccess: () => invalidateHabitData(qc),
    onError: () => toast.error('Nie udało się przywrócić nawyku.'),
  })
}

export function useArchiveHabit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id }: { id: number }) => habitsApi.archive(id),
    onSuccess: async (_data, { id }) => {
      await invalidateHabitData(qc)
      toast('Zarchiwizowano', {
        action: {
          label: 'Cofnij',
          onClick: () => {
            habitsApi
              .restore(id)
              .then(() => invalidateHabitData(qc))
              .catch(() => toast.error('Nie udało się przywrócić nawyku.'))
          },
        },
      })
    },
  })
}

type DeleteSnapshot = { today: TodaySnapshot; list: HabitsListResponse | undefined }

/** Trwałe usunięcie nawyku: znika natychmiast z Dziś i z listy Nawyki, błąd przywraca poprzedni stan i pokazuje toast. */
export function useDeleteHabit() {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: ['habitDelete'],
    mutationFn: ({ id }: { id: number }) => habitsApi.remove(id),
    ...optimisticMutation<{ id: number }, DeleteSnapshot>({
      queryClient: qc,
      mutationKey: ['habitDelete'],
      cancel: [queryKeys.today, queryKeys.habitsList],
      snapshot: () => ({ today: snapshotTodayQueries(qc), list: qc.getQueryData<HabitsListResponse>(queryKeys.habitsList) }),
      apply: ({ id }) => {
        patchTodayQueries(qc, (d) => ({ ...d, habits: { items: d.habits.items.filter((h) => h.id !== id) } }))
        qc.setQueryData<HabitsListResponse>(queryKeys.habitsList, (d) =>
          d ? { ...d, active: d.active.filter((h) => h.id !== id), archived: d.archived.filter((h) => h.id !== id) } : d,
        )
      },
      rollback: (_vars, previous) => {
        restoreTodayQueries(qc, previous.today)
        qc.setQueryData(queryKeys.habitsList, previous.list)
      },
      errorMessage: (error) =>
        isApiError(error) && error.isNetwork ? 'Brak połączenia — nie usunięto nawyku.' : 'Nie udało się usunąć nawyku, spróbuj ponownie.',
      invalidate: () => invalidateHabitData(qc),
    }),
    onSuccess: (_data, { id }) => {
      qc.removeQueries({ queryKey: queryKeys.habitDetail(id) })
      toast.success('Usunięto nawyk')
    },
  })
}

export function useReorderHabits() {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: ['habitsOrder'],
    mutationFn: (ids: number[]) => habitsApi.reorder(ids),
    ...optimisticMutation<number[], HabitsListResponse>({
      queryClient: qc,
      mutationKey: ['habitsOrder'],
      cancel: [queryKeys.habitsList],
      snapshot: () => qc.getQueryData<HabitsListResponse>(queryKeys.habitsList),
      apply: (ids, previous) => {
        if (!previous) return
        const byId = new Map(previous.active.map((h) => [h.id, h]))
        const active = ids.flatMap((id) => {
          const h = byId.get(id)
          return h ? [h] : []
        })
        qc.setQueryData<HabitsListResponse>(queryKeys.habitsList, { ...previous, active })
      },
      rollback: (_ids, previous) => qc.setQueryData(queryKeys.habitsList, previous),
      errorMessage: (error) =>
        isApiError(error) && error.isNetwork ? 'Brak połączenia — nie zapisano zmian.' : 'Nie udało się zmienić kolejności.',
      invalidate: () => qc.invalidateQueries({ queryKey: queryKeys.habitsList }),
    }),
  })
}

// --- Odhaczanie (optimistic update) -------------------------------------------------------------

export type LogAction =
  | { type: 'toggle' }
  | { type: 'increment' }
  | { type: 'set'; value: number }
  | { type: 'status'; status: 'skipped' | 'freeze' }
  | { type: 'clear' }

export interface LogVariables {
  date: string
  action: LogAction
}

type TodayLog = TodayHabit['log']

function sameLog(a: TodayLog, b: TodayLog): boolean {
  if (a === null || b === null) return a === b
  return a.status === b.status && a.value === b.value
}

function quantityLog(value: number, target: number): TodayLog {
  const v = round3(value)
  if (v <= 0) return null
  return { status: v >= target ? 'done' : 'partial', value: v }
}

/** Wynik akcji względem aktualnego wpisu (czysta funkcja — łatwa do testowania). */
export function applyLogAction(habit: Pick<TodayHabit, 'type' | 'target' | 'step'>, current: TodayLog, action: LogAction): TodayLog {
  switch (action.type) {
    case 'clear':
      return null
    case 'status':
      return { status: action.status, value: 0 }
    case 'toggle':
      return current?.status === 'done' ? null : { status: 'done', value: habit.type === 'quantity' ? (habit.target ?? 1) : 1 }
    case 'set':
      return habit.type === 'quantity' && habit.target ? quantityLog(action.value, habit.target) : current
    case 'increment': {
      if (habit.type !== 'quantity' || !habit.target) return current
      const base = current && (current.status === 'done' || current.status === 'partial') ? current.value : 0
      return quantityLog(base + (habit.step ?? 1), habit.target)
    }
  }
}

/**
 * Nawyk z nowym wpisem (optimistic). Zmiana z „pominięte” na cokolwiek innego oznacza, że `streakBefore` z serwera
 * (wyzerowane przez pominięcie) przestało być wiarygodne — flaga `streakStale` ukrywa serię do odświeżenia danych.
 */
export function withOptimisticLog(habit: TodayHabit, log: TodayLog): TodayHabit {
  const streakStale = habit.streakStale || (habit.log?.status === 'skipped' && log?.status !== 'skipped')
  return { ...habit, log, ...(streakStale ? { streakStale: true } : {}) }
}

function updateTodayLog(qc: QueryClient, habitId: number, date: string, log: TodayLog) {
  patchTodayQueries(qc, (data) =>
    data.date === date
      ? { ...data, habits: { items: data.habits.items.map((h) => (h.id === habitId ? withOptimisticLog(h, log) : h)) } }
      : data,
  )
}

function readTodayHabit(qc: QueryClient, habitId: number, date: string): TodayHabit | undefined {
  return findInTodayQueries(qc, (d) => d.habits.items.find((h) => h.id === habitId), date)
}

function readTodayLog(qc: QueryClient, habitId: number, date: string): TodayLog | undefined {
  return readTodayHabit(qc, habitId, date)?.log
}

/**
 * Odhaczanie z optimistic update (jedno wywołanie hooka = jeden nawyk): zmiana widoczna od razu,
 * żądania jednego nawyku idą po kolei (scope),
 * a przy błędzie wpis wraca do poprzedniej wartości (o ile nikt go w międzyczasie nie zmienił).
 * Na serwer wysyłamy stan z cache (wynik kolejnych dotknięć), więc szybkie tapnięcia się nie gubią.
 */
export function useHabitLogMutation(habitId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: ['habitLog'],
    scope: { id: `habitLog-${habitId}` },
    mutationFn: async ({ date }: LogVariables) => {
      const log = readTodayLog(qc, habitId, date)
      if (log === undefined) return
      if (log === null) return habitsApi.deleteLog(habitId, date)
      const habit = readTodayHabit(qc, habitId, date)
      if (log.status === 'skipped' || log.status === 'freeze') return habitsApi.putLog(habitId, date, { status: log.status })
      if (habit?.type === 'quantity') return habitsApi.putLog(habitId, date, { value: log.value })
      return habitsApi.putLog(habitId, date, { status: 'done' })
    },
    ...optimisticMutation<LogVariables, { previous: TodayLog; applied: TodayLog }>({
      queryClient: qc,
      mutationKey: ['habitLog'],
      cancel: [queryKeys.today],
      snapshot: ({ date, action }) => {
        const habit = readTodayHabit(qc, habitId, date)
        return habit ? { previous: habit.log, applied: applyLogAction(habit, habit.log, action) } : undefined
      },
      apply: ({ date }, snapshot) => {
        if (snapshot) updateTodayLog(qc, habitId, date, snapshot.applied)
      },
      isApplied: ({ date }, snapshot) => {
        const current = readTodayLog(qc, habitId, date)
        return current !== undefined && sameLog(current, snapshot.applied)
      },
      rollback: ({ date }, snapshot) => updateTodayLog(qc, habitId, date, snapshot.previous),
      errorMessage: (error) =>
        isApiError(error) && error.isNetwork ? 'Brak połączenia — nie zapisano zmian.' : 'Nie udało się zapisać, spróbuj ponownie.',
      invalidate: () => invalidateHabitData(qc),
    }),
  })
}
