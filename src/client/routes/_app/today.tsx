import { createFileRoute } from '@tanstack/react-router'
import { TodayScreen } from '@/client/features/today/TodayScreen'

export const Route = createFileRoute('/_app/today')({
  component: TodayScreen,
})
