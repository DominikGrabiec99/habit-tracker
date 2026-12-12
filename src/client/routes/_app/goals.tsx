import { createFileRoute } from '@tanstack/react-router'
import { ComingSoon } from '@/client/features/navigation/ComingSoon'

export const Route = createFileRoute('/_app/goals')({
  component: () => <ComingSoon title="Cele" description="Cele miesięczne, tygodniowe i dzienne pojawią się w kolejnych etapach." backToMore />,
})
