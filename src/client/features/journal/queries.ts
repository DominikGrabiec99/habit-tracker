import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { queryKeys } from '@/client/lib/queryKeys'
import { journalApi } from './api'

export const journalListQueryOptions = infiniteQueryOptions({
  queryKey: queryKeys.journalList,
  queryFn: ({ pageParam }) => journalApi.list(pageParam),
  initialPageParam: null as string | null,
  getNextPageParam: (last) => last.nextCursor,
  refetchOnWindowFocus: true,
})

export const journalEntryQueryOptions = (date: string) =>
  queryOptions({
    queryKey: queryKeys.journalEntry(date),
    queryFn: () => journalApi.entry(date),
    staleTime: 0,
  })
