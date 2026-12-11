import { createFileRoute } from '@tanstack/react-router'
import { ComingSoon } from '@/client/features/navigation/ComingSoon'

export const Route = createFileRoute('/_app/habits')({
  component: () => (
    <ComingSoon title="Nawyki" description="Tutaj zobaczysz swoje nawyki i serie. Dodawanie nawyków pojawi się w następnym etapie." />
  ),
})
