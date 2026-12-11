import { queryOptions } from '@tanstack/react-query'
import { queryKeys } from '@/client/lib/queryKeys'
import { todayApi } from './api'

export const todayQueryOptions = queryOptions({
  queryKey: queryKeys.today,
  queryFn: todayApi.get,
  refetchOnWindowFocus: true,
})
