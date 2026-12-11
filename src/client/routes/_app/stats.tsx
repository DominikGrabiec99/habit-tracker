import { createFileRoute } from '@tanstack/react-router'
import { ComingSoon } from '@/client/features/navigation/ComingSoon'

export const Route = createFileRoute('/_app/stats')({
  component: () => <ComingSoon title="Statystyki" description="Statystyki realizacji pojawią się w kolejnych etapach." backToMore />,
})
