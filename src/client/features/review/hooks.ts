import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { queryKeys } from '@/client/lib/queryKeys'
import type { ReviewInputRaw } from '@/shared/schemas/reviews'
import { reviewApi } from './api'

/** Zapis przeglądu tygodnia; błędy pokazuje formularz (pole `form`/serwer), sukces — toast. */
export function useSaveReview() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ weekStart, input }: { weekStart: string; input: ReviewInputRaw }) => reviewApi.save(weekStart, input),
    onSuccess: async (data, { weekStart }) => {
      qc.setQueryData(queryKeys.review(weekStart), data)
      toast.success('Zapisano przegląd tygodnia')
    },
  })
}
