import { queryOptions } from '@tanstack/react-query'
import { queryKeys } from '@/client/lib/queryKeys'
import type { StatsRange } from '@/shared/stats'
import { statsApi } from './api'

/** `from` = początek okresu (klucz cache); zawsze odświeżane przy wejściu, bo zależy od nawyków, zadań i dziennika. */
export const statsQueryOptions = (range: StatsRange, from: string) =>
  queryOptions({
    queryKey: queryKeys.stats(range, from),
    queryFn: () => statsApi.get(range, from),
    staleTime: 0,
    refetchOnWindowFocus: true,
  })
