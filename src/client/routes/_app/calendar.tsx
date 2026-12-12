import { createFileRoute } from '@tanstack/react-router'
import { CalendarScreen } from '@/client/features/calendar/CalendarScreen'
import type { CalendarView } from '@/client/features/calendar/layout'
import { isValidDay } from '@/client/lib/date'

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
