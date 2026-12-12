import { createFileRoute } from '@tanstack/react-router'
import { ReviewScreen } from '@/client/features/review/ReviewScreen'

export const Route = createFileRoute('/_app/review')({
  component: ReviewScreen,
})
