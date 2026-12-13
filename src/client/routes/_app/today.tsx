import { createFileRoute } from '@tanstack/react-router'
import { todayQueryOptions } from '@/client/features/today/queries'
import { TodayScreen } from '@/client/features/today/TodayScreen'

export const Route = createFileRoute('/_app/today')({
  // Prefetch bez await: nie blokuje nawigacji (offline dane idą z cache), błąd prefetchu nie wywala trasy.
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(todayQueryOptions)
  },
  // `?summary=1` (z powiadomienia wieczornego) otwiera arkusz podsumowania dnia.
  validateSearch: (search: Record<string, unknown>): { summary?: 1 } => (Number(search['summary']) === 1 ? { summary: 1 } : {}),
  component: TodayScreen,
})
