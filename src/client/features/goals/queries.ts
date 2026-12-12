import { queryOptions } from '@tanstack/react-query'
import { queryKeys } from '@/client/lib/queryKeys'
import type { GoalPeriod } from '@/shared/schemas/goals'
import { goalsApi } from './api'

export const goalsQueryOptions = (period: GoalPeriod, start: string) =>
  queryOptions({
    queryKey: queryKeys.goalsList(period, start),
    queryFn: () => goalsApi.list(period, start),
    refetchOnWindowFocus: true,
  })

export const goalDetailQueryOptions = (id: number) =>
  queryOptions({
    queryKey: queryKeys.goalDetail(id),
    queryFn: () => goalsApi.detail(id),
    staleTime: 0,
  })

export const goalOptionsQueryOptions = queryOptions({
  queryKey: queryKeys.goalOptions,
  queryFn: goalsApi.options,
})
