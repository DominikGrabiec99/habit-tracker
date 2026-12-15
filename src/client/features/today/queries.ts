import { queryOptions } from '@tanstack/react-query'
import { queryKeys } from '@/client/lib/queryKeys'
import { todayApi } from './api'
import { planApi } from './planApi'

export const todayQueryOptions = queryOptions({
  queryKey: queryKeys.today,
  queryFn: () => todayApi.get(),
  refetchOnWindowFocus: true,
})

/** Ekran „Dziś” dla wybranego dnia: dziś ma klucz `today` (persystowany offline), pozostałe dni `['today', data]`. */
export const todayDayQueryOptions = (date: string, today: string) => {
  const isToday = date === today
  return queryOptions({
    queryKey: isToday ? queryKeys.today : queryKeys.todayDay(date),
    queryFn: () => todayApi.get(isToday ? undefined : date),
    refetchOnWindowFocus: true,
  })
}

/** Top 3 wybranego dnia (kalendarz). */
export const planDayQueryOptions = (date: string) => queryOptions({ queryKey: queryKeys.planDay(date), queryFn: () => planApi.get(date) })

/** Kandydaci do Top 3 dnia innego niż dziś (zadania i cele tego dnia + obecny plan). */
export const planCandidatesQueryOptions = (date: string) =>
  queryOptions({ queryKey: queryKeys.planCandidates(date), queryFn: () => planApi.candidates(date) })
