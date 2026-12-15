import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { queryKeys } from '@/client/lib/queryKeys'
import type { PlanInput } from '@/shared/schemas/plan'
import type { TodayResponse } from '@/shared/schemas/today'
import { planApi } from './planApi'

/** Zapis Top 3 dowolnego dnia; dla dziś odpowiedź serwera od razu trafia do cache ekranu Dziś. */
export function useSavePlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ date, input }: { date: string; input: PlanInput }) => planApi.save(date, input),
    onSuccess: async ({ items }, { date }) => {
      qc.setQueryData<TodayResponse>(queryKeys.today, (d) => (d && d.date === date ? { ...d, plan: { items } } : d))
      await Promise.all([qc.invalidateQueries({ queryKey: queryKeys.today }), qc.invalidateQueries({ queryKey: queryKeys.plan })])
      toast.success('Zapisano plan dnia')
    },
  })
}
