import type { QueryClient, QueryKey } from '@tanstack/react-query'
import type { TodayResponse } from '@/shared/schemas/today'
import { queryKeys } from './queryKeys'

/**
 * Ekran „Dziś” trzyma jedno zapytanie na dzień (`['today']` dla dziś, `['today', data]` dla pozostałych dni).
 * Poniższe funkcje działają na wszystkich naraz, więc optimistic update i odświeżenia nie muszą znać wybranego dnia.
 */
export function patchTodayQueries(qc: QueryClient, fn: (data: TodayResponse) => TodayResponse): void {
  qc.setQueriesData<TodayResponse>({ queryKey: queryKeys.today }, (d) => (d ? fn(d) : d))
}

/** Pierwsza niepusta wartość wybrana z zapytań „Dziś” (opcjonalnie tylko z dnia `date`). */
export function findInTodayQueries<T>(qc: QueryClient, pick: (data: TodayResponse) => T | undefined, date?: string): T | undefined {
  for (const [, data] of qc.getQueriesData<TodayResponse>({ queryKey: queryKeys.today })) {
    if (!data || (date !== undefined && data.date !== date)) continue
    const found = pick(data)
    if (found !== undefined) return found
  }
  return undefined
}

export type TodaySnapshot = [QueryKey, TodayResponse | undefined][]

export function snapshotTodayQueries(qc: QueryClient): TodaySnapshot {
  return qc.getQueriesData<TodayResponse>({ queryKey: queryKeys.today })
}

export function restoreTodayQueries(qc: QueryClient, snapshot: TodaySnapshot): void {
  for (const [key, data] of snapshot) qc.setQueryData(key, data)
}
