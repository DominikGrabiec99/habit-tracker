import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { queryKeys } from '@/client/lib/queryKeys'
import { tagsApi, tasksApi } from './api'

export const tasksOpenQueryOptions = queryOptions({
  queryKey: queryKeys.tasksOpen,
  queryFn: tasksApi.list,
  refetchOnWindowFocus: true,
})

export const tasksBacklogQueryOptions = queryOptions({
  queryKey: queryKeys.tasksBacklog,
  queryFn: tasksApi.backlog,
})

export const tasksDoneQueryOptions = (tagId: number | null) =>
  infiniteQueryOptions({
    queryKey: queryKeys.tasksDone(tagId),
    queryFn: ({ pageParam }) => tasksApi.done({ cursor: pageParam, tagId }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  })

export const taskDetailQueryOptions = (id: number) =>
  queryOptions({
    queryKey: queryKeys.taskDetail(id),
    queryFn: () => tasksApi.detail(id),
    staleTime: 0,
  })

export const tagsQueryOptions = queryOptions({
  queryKey: queryKeys.tags,
  queryFn: tagsApi.list,
})
