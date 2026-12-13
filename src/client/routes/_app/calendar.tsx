import { createFileRoute } from '@tanstack/react-router'
import { calendarQueryOptions } from '@/client/features/calendar/queries'
import { CalendarScreen } from '@/client/features/calendar/CalendarScreen'
import { rangeFor, type CalendarView } from '@/client/features/calendar/layout'
import { isValidDay, todayInWarsaw } from '@/client/lib/date'

interface CalendarSearch {
  view?: CalendarView
  date?: string
}

const VIEWS: readonly string[] = ['day', 'week', 'month']

export const Route = createFileRoute('/_app/calendar')({
  validateSearch: (search: Record<string, unknown>): CalendarSearch => ({
    view: typeof search['view'] === 'string' && VIEWS.includes(search['view']) ? (search['view'] as CalendarView) : undefined,
    date: typeof search['date'] === 'string' && isValidDay(search['date']) ? search['date'] : undefined,
  }),
  loaderDeps: ({ search }) => ({ view: search.view, date: search.date }),
  // Prefetch bez await: nie blokuje nawigacji (offline dane idą z cache), błąd prefetchu nie wywala trasy.
  loader: ({ context, deps }) => {
    const range = rangeFor(deps.view ?? 'week', deps.date ?? todayInWarsaw())
    void context.queryClient.prefetchQuery(calendarQueryOptions(range.from, range.to))
  },
  component: CalendarRoute,
})

function CalendarRoute() {
  const { view, date } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <CalendarScreen
      view={view ?? 'week'}
      date={date}
      onChange={(next, options) =>
        void navigate({
          search: (prev) => ({ ...prev, ...next }),
          replace: !options?.push,
        })
      }
    />
  )
}
