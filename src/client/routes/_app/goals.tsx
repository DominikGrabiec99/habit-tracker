import { createFileRoute } from '@tanstack/react-router'
import { goalsQueryOptions } from '@/client/features/goals/queries'
import { todayInWarsaw } from '@/client/lib/date'
import { periodStartFor } from '@/shared/goals'
import { GoalsScreen } from '@/client/features/goals/GoalsScreen'

export const Route = createFileRoute('/_app/goals')({
  // Prefetch bez await: nie blokuje nawigacji (offline dane idą z cache), błąd prefetchu nie wywala trasy.
  loader: ({ context }) => {
    // Domyślny widok ekranu: bieżący tydzień.
    void context.queryClient.prefetchQuery(goalsQueryOptions('week', periodStartFor('week', todayInWarsaw())))
  },
  component: GoalsScreen,
})
