import { createFileRoute } from '@tanstack/react-router'
import { ComingSoon } from '@/client/features/navigation/ComingSoon'

export const Route = createFileRoute('/_app/review')({
  component: () => <ComingSoon title="Przegląd tygodnia" description="Podsumowanie tygodnia pojawi się w kolejnych etapach." backToMore />,
})
