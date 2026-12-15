import { createFileRoute } from '@tanstack/react-router'
import { todayDayQueryOptions } from '@/client/features/today/queries'
import { TodayScreen } from '@/client/features/today/TodayScreen'
import { selectableDay } from '@/client/features/today/selectedDay'
import { todayInWarsaw } from '@/client/lib/date'

interface TodaySearch {
  summary?: 1
  /** Wybrany dzień `YYYY-MM-DD`; brak = dziś. */
  date?: string
}

export const Route = createFileRoute('/_app/today')({
  // `?summary=1` (z powiadomienia wieczornego) otwiera arkusz podsumowania dnia; `?date=` wybiera dzień (−30…+30 dni).
  validateSearch: (search: Record<string, unknown>): TodaySearch => {
    const date = selectableDay(search['date'], todayInWarsaw())
    return { ...(Number(search['summary']) === 1 ? { summary: 1 as const } : {}), ...(date ? { date } : {}) }
  },
  loaderDeps: ({ search }) => ({ date: search.date }),
  // Prefetch bez await: nie blokuje nawigacji (offline dane idą z cache), błąd prefetchu nie wywala trasy.
  loader: ({ context, deps }) => {
    const today = todayInWarsaw()
    void context.queryClient.prefetchQuery(todayDayQueryOptions(deps.date ?? today, today))
  },
  component: TodayScreen,
})
