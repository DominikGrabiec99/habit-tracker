import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { z } from 'zod'
import { HabitsScreen } from '@/client/features/habits/HabitsScreen'

export const Route = createFileRoute('/_app/habits')({
  validateSearch: z.object({ habit: z.coerce.number().int().positive().optional().catch(undefined) }),
  component: HabitsPage,
})

function HabitsPage() {
  const { habit } = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSelect = useCallback((id: number) => void navigate({ search: { habit: id }, replace: true }), [navigate])
  return <HabitsScreen selectedId={habit} onSelect={onSelect} />
}
