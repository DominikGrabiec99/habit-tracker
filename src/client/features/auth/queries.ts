import { queryOptions } from '@tanstack/react-query'
import { queryKeys } from '@/client/lib/queryKeys'
import { authApi } from './api'

export const meQueryOptions = queryOptions({
  queryKey: queryKeys.me,
  queryFn: authApi.me,
  staleTime: 5 * 60 * 1000,
  retry: false,
})

export const setupStatusQueryOptions = queryOptions({
  queryKey: queryKeys.setupStatus,
  queryFn: authApi.setupStatus,
  staleTime: 0,
})
