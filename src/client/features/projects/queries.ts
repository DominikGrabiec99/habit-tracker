import { queryOptions } from '@tanstack/react-query'
import { queryKeys } from '@/client/lib/queryKeys'
import { projectsApi } from './api'

export const projectsListQueryOptions = queryOptions({
  queryKey: queryKeys.projectsList,
  queryFn: projectsApi.list,
  refetchOnWindowFocus: true,
})

export const projectDetailQueryOptions = (id: number) =>
  queryOptions({
    queryKey: queryKeys.projectDetail(id),
    queryFn: () => projectsApi.detail(id),
    refetchOnWindowFocus: true,
  })
