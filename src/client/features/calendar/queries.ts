import { queryOptions } from '@tanstack/react-query'
import { queryKeys } from '@/client/lib/queryKeys'
import { calendarApi } from './api'

export const calendarQueryOptions = (from: string, to: string) =>
  queryOptions({
    queryKey: queryKeys.calendarRange(from, to),
    queryFn: () => calendarApi.get(from, to),
    refetchOnWindowFocus: true,
  })
