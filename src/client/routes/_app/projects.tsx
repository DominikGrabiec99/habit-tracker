import { createFileRoute } from '@tanstack/react-router'
import { ComingSoon } from '@/client/features/navigation/ComingSoon'

export const Route = createFileRoute('/_app/projects')({
  component: () => <ComingSoon title="Projekty" description="Projekty i kamienie milowe pojawią się w kolejnych etapach." backToMore />,
})
