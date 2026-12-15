import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { EmptyState } from '@/client/components/organisms/EmptyState'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { OfflineNotice } from '@/client/components/organisms/OfflineNotice'
import { Fab } from '@/client/components/organisms/Fab'
import { ScreenHeader } from '@/client/components/organisms/ScreenHeader'
import { isApiError } from '@/client/lib/api'
import { useOnline } from '@/client/lib/useOnline'
import type { HabitDto } from '@/shared/schemas/habits'
import { ArchivedHabits } from './ArchivedHabits'
import { DeleteHabitDialog } from './DeleteHabitDialog'
import { HabitDetailCard } from './HabitDetailCard'
import { HabitFormSheet } from './HabitFormSheet'
import { HabitList } from './HabitList'
import { HabitsSkeleton } from './HabitsSkeleton'
import { useReorderHabits } from './hooks'
import { habitsListQueryOptions } from './queries'

export interface HabitsScreenProps {
  selectedId: number | undefined
  onSelect: (id: number) => void
}

export function HabitsScreen({ selectedId, onSelect }: HabitsScreenProps) {
  const online = useOnline()
  const query = useQuery(habitsListQueryOptions)
  const reorder = useReorderHabits()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<HabitDto | undefined>()
  const [deleting, setDeleting] = useState<HabitDto | null>(null)
  const [reordering, setReordering] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)

  const data = query.data
  const activeIds = data?.active.map((h) => h.id) ?? []
  const current = selectedId !== undefined && activeIds.includes(selectedId) ? selectedId : (activeIds[0] ?? null)

  // Po usunięciu/archiwizacji wybranego nawyku wyrównaj adres do faktycznie pokazanego.
  useEffect(() => {
    if (current !== null && current !== selectedId && data) onSelect(current)
  }, [current, selectedId, data, onSelect])

  const openCreate = () => {
    setEditing(undefined)
    setFormOpen(true)
  }

  const select = (id: number) => {
    onSelect(id)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    cardRef.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
  }

  const move = (id: number, direction: -1 | 1) => {
    const index = activeIds.indexOf(id)
    const target = index + direction
    if (index < 0 || target < 0 || target >= activeIds.length) return
    const next = [...activeIds]
    const moved = next.splice(index, 1)
    next.splice(target, 0, ...moved)
    reorder.mutate(next)
  }

  const header = <ScreenHeader title="Nawyki" />

  // networkMode 'online' pauzuje zapytania offline (fetchStatus 'paused') — nie ma wtedy błędu sieci.
  const offline = !online || query.fetchStatus === 'paused' || (query.isError && isApiError(query.error) && query.error.isNetwork)

  let body
  if (!data && offline) {
    body = <ErrorState message="Brak połączenia z internetem." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else if (query.isPending) {
    body = <HabitsSkeleton />
  } else if (!data) {
    body = (
      <ErrorState
        message={isApiError(query.error) && query.error.isNetwork ? 'Brak połączenia z internetem.' : 'Nie udało się wczytać nawyków.'}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    )
  } else {
    body = (
      <div className="flex flex-col gap-5">
        {offline ? <OfflineNotice /> : null}
        {data.active.length === 0 ? (
          <EmptyState
            title="Nie masz jeszcze nawyków"
            description="Dodaj pierwszy nawyk, a zobaczysz tu serie i postęp z ostatnich tygodni."
            action={<Button onClick={openCreate}>Dodaj pierwszy nawyk</Button>}
          />
        ) : (
          <>
            {current !== null ? (
              <div ref={cardRef} className="scroll-mt-4">
                <HabitDetailCard
                  habitId={current}
                  onEdit={(habit) => {
                    setEditing(habit)
                    setFormOpen(true)
                  }}
                  onDelete={setDeleting}
                />
              </div>
            ) : null}
            <HabitList
              data={data}
              selectedId={current}
              onSelect={select}
              reordering={reordering}
              onToggleReordering={() => setReordering((v) => !v)}
              onMove={move}
            />
          </>
        )}
        <ArchivedHabits habits={data.archived} />
      </div>
    )
  }

  return (
    <>
      {header}
      {body}
      <Fab label="Nowy nawyk" onClick={openCreate} />
      <HabitFormSheet open={formOpen} onOpenChange={setFormOpen} habit={editing} />
      <DeleteHabitDialog habit={deleting} onOpenChange={(open) => !open && setDeleting(null)} />
    </>
  )
}
