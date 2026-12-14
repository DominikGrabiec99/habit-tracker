import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/client/components/atoms/Button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/client/components/organisms/Sheet'
import { isApiError } from '@/client/lib/api'
import type { HabitDto } from '@/shared/schemas/habits'
import { ArchiveHabitDialog } from './ArchiveHabitDialog'
import { HabitForm } from './HabitForm'
import { valuesFromHabit, type HabitFormErrors } from './habitFormModel'
import { useArchiveHabit, useCreateHabit, useUpdateHabit } from './hooks'
import { habitsListQueryOptions } from './queries'

export interface HabitFormSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Brak = tworzenie nowego nawyku. */
  habit?: HabitDto
}

function errorsFrom(error: unknown): HabitFormErrors {
  if (!isApiError(error)) return {}
  if (error.isNetwork) return { form: 'Brak połączenia z internetem. Spróbuj ponownie.' }
  return { [error.field ?? 'form']: error.message }
}

export function HabitFormSheet({ open, onOpenChange, habit }: HabitFormSheetProps) {
  const navigate = useNavigate()
  const create = useCreateHabit()
  const update = useUpdateHabit()
  const archive = useArchiveHabit()
  const list = useQuery({ ...habitsListQueryOptions, enabled: open })
  const [confirmArchive, setConfirmArchive] = useState(false)
  const editing = habit !== undefined
  const pending = create.isPending || update.isPending || archive.isPending
  const initialValues = useMemo(() => (habit ? valuesFromHabit(habit) : undefined), [habit])
  const categories = useMemo(
    () => [...new Set((list.data?.active ?? []).flatMap((h) => (h.category ? [h.category] : [])))].sort((a, b) => a.localeCompare(b, 'pl')),
    [list.data],
  )
  const serverErrors = errorsFrom(create.error ?? update.error)

  const close = (next: boolean) => {
    if (pending) return
    if (!next) {
      create.reset()
      update.reset()
    }
    onOpenChange(next)
  }

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent onInteractOutside={(e) => pending && e.preventDefault()}>
        <SheetHeader>
          <SheetTitle>{editing ? 'Edytuj nawyk' : 'Nowy nawyk'}</SheetTitle>
          <SheetDescription className="sr-only">Formularz nawyku: nazwa, typ, harmonogram, ikona i kolor.</SheetDescription>
        </SheetHeader>
        <HabitForm
          key={habit?.id ?? 'new'}
          initialValues={initialValues}
          editing={editing}
          pending={create.isPending || update.isPending}
          serverErrors={serverErrors}
          categories={categories}
          submitLabel={editing ? 'Zapisz zmiany' : 'Dodaj nawyk'}
          onSubmit={(input) => {
            if (habit) update.mutate({ id: habit.id, input }, { onSuccess: () => onOpenChange(false) })
            else
              // Nowy nawyk: zamknij arkusz i wróć na Dziś (toast „Dodano nawyk” pokazuje hook).
              create.mutate(input, {
                onSuccess: () => {
                  onOpenChange(false)
                  void navigate({ to: '/today' })
                },
              })
          }}
          archiveSlot={
            habit ? (
              <>
                <Button variant="outline" className="w-full" disabled={pending} onClick={() => setConfirmArchive(true)}>
                  Archiwizuj
                </Button>
                <ArchiveHabitDialog
                  name={habit.name}
                  open={confirmArchive}
                  onOpenChange={setConfirmArchive}
                  pending={archive.isPending}
                  onConfirm={() =>
                    archive.mutate(
                      { id: habit.id },
                      {
                        onSuccess: () => {
                          setConfirmArchive(false)
                          onOpenChange(false)
                        },
                        onError: () => toast.error('Nie udało się zarchiwizować nawyku.'),
                        onSettled: () => setConfirmArchive(false),
                      },
                    )
                  }
                />
              </>
            ) : null
          }
        />
      </SheetContent>
    </Sheet>
  )
}
