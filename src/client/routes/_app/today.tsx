import { createFileRoute } from '@tanstack/react-router'
import { TodayScreen } from '@/client/features/today/TodayScreen'

export const Route = createFileRoute('/_app/today')({
  // `?summary=1` (z powiadomienia wieczornego) otwiera arkusz podsumowania dnia.
  validateSearch: (search: Record<string, unknown>): { summary?: 1 } => (Number(search['summary']) === 1 ? { summary: 1 } : {}),
  component: TodayScreen,
})
