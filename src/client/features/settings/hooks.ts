import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/client/lib/queryKeys'
import { icsApi } from './api'

export const icsLinkQueryOptions = queryOptions({
  queryKey: queryKeys.icsLink,
  queryFn: icsApi.get,
  staleTime: 0,
})

export function useRotateIcsLink() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: icsApi.rotate,
    onSuccess: (data) => qc.setQueryData(queryKeys.icsLink, data),
  })
}
