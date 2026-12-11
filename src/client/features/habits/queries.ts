import { queryOptions } from '@tanstack/react-query'
import { queryKeys } from '@/client/lib/queryKeys'
import { habitsApi } from './api'

export const habitsListQueryOptions = queryOptions({
  queryKey: queryKeys.habitsList,
  queryFn: habitsApi.list,
})

export const habitDetailQueryOptions = (id: number) =>
  queryOptions({
    queryKey: queryKeys.habitDetail(id),
    queryFn: () => habitsApi.detail(id),
  })
