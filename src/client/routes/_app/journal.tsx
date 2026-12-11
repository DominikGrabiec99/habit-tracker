import { createFileRoute } from '@tanstack/react-router'
import { ComingSoon } from '@/client/features/navigation/ComingSoon'

export const Route = createFileRoute('/_app/journal')({
  component: () => (
    <ComingSoon title="Dziennik" description="Notatki dnia, nastrój i energia pojawią się w kolejnych etapach." backToMore />
  ),
})
