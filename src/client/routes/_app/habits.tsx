import { createFileRoute, useRouter } from '@tanstack/react-router'
import { habitsListQueryOptions } from '@/client/features/habits/queries'
import { useCallback } from 'react'
import { z } from 'zod'
import { HabitsScreen } from '@/client/features/habits/HabitsScreen'

export const Route = createFileRoute('/_app/habits')({
  // Prefetch bez await: nie blokuje nawigacji (offline dane idą z cache), błąd prefetchu nie wywala trasy.
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(habitsListQueryOptions)
  },
  validateSearch: z.object({ habit: z.coerce.number().int().positive().optional().catch(undefined) }),
  component: HabitsPage,
})

function HabitsPage() {
  const { habit } = Route.useSearch()
  const navigate = Route.useNavigate()
  const router = useRouter()
  const onSelect = useCallback(
    (id: number) => {
      // Po opuszczeniu ekranu (np. przejście na Dziś po dodaniu nawyku) nie cofamy nawigacji.
      if (router.state.location.pathname !== '/habits') return
      void navigate({ search: { habit: id }, replace: true })
    },
    [navigate, router],
  )
  return <HabitsScreen selectedId={habit} onSelect={onSelect} />
}
