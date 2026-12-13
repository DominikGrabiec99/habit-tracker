import { queryOptions } from '@tanstack/react-query'
import { queryKeys } from '@/client/lib/queryKeys'
import type { ValuesRange } from '@/shared/habitValues'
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

export const habitValuesQueryOptions = (id: number, range: ValuesRange) =>
  queryOptions({
    queryKey: queryKeys.habitValues(id, range),
    queryFn: () => habitsApi.values(id, range),
  })
