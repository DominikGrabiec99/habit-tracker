import { createFileRoute } from '@tanstack/react-router'
import { JournalScreen } from '@/client/features/journal/JournalScreen'

export const Route = createFileRoute('/_app/journal')({
  component: JournalScreen,
})
