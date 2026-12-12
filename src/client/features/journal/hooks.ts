import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { queryKeys } from '@/client/lib/queryKeys'
import type { JournalInputRaw } from '@/shared/schemas/journal'
import type { TodayResponse } from '@/shared/schemas/today'
import { journalApi } from './api'

/** Zapis wpisu dnia; po sukcesie dzisiejszy wpis trafia od razu do cache ekranu Dziś. */
export function useSaveJournal(options: { successMessage?: string } = {}) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ date, input }: { date: string; input: JournalInputRaw }) => journalApi.save(date, input),
    onSuccess: async ({ entry }, { date }) => {
      qc.setQueryData<TodayResponse>(queryKeys.today, (d) => (d && d.date === date ? { ...d, journal: entry } : d))
      qc.setQueryData(queryKeys.journalEntry(date), { entry })
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.journalList }),
        qc.invalidateQueries({ queryKey: queryKeys.today }),
      ])
      toast.success(options.successMessage ?? 'Zapisano wpis')
    },
  })
}
