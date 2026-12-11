import { createFileRoute } from '@tanstack/react-router'
import { ComingSoon } from '@/client/features/navigation/ComingSoon'

export const Route = createFileRoute('/_app/calendar')({
  component: () => <ComingSoon title="Kalendarz" description="Widoki dzień, tydzień i miesiąc pojawią się w kolejnych etapach." />,
})
