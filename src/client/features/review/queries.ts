import { queryOptions } from '@tanstack/react-query'
import { queryKeys } from '@/client/lib/queryKeys'
import { reviewApi } from './api'

export const reviewQueryOptions = (weekStart: string) =>
  queryOptions({
    queryKey: queryKeys.review(weekStart),
    queryFn: () => reviewApi.get(weekStart),
    staleTime: 0,
  })
