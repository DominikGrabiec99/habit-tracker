import { createFileRoute } from '@tanstack/react-router'
import { statsQueryOptions } from '@/client/features/stats/queries'
import { todayInWarsaw } from '@/client/lib/date'
import { statsPeriod } from '@/shared/stats'
import { StatsScreen } from '@/client/features/stats/StatsScreen'

export const Route = createFileRoute('/_app/stats')({
  // Prefetch bez await: nie blokuje nawigacji (offline dane idą z cache), błąd prefetchu nie wywala trasy.
  loader: ({ context }) => {
    // Domyślny widok ekranu: bieżący tydzień.
    void context.queryClient.prefetchQuery(statsQueryOptions('week', statsPeriod('week', todayInWarsaw()).from))
  },
  component: StatsScreen,
})
