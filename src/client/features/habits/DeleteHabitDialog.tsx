import { toast } from 'sonner'
import { Button } from '@/client/components/atoms/Button'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/client/components/organisms/AlertDialog'
import { useArchiveHabit, useDeleteHabit } from './hooks'

export interface DeleteHabitDialogProps {
  /** Brak = dialog zamknięty. */
  habit: { id: number; name: string } | null
  onOpenChange: (open: boolean) => void
  /** Po usunięciu albo archiwizacji (np. zamknięcie arkusza nadrzędnego). */
  onDone?: () => void
}

/** Potwierdzenie trwałego usunięcia nawyku z propozycją archiwizacji (zachowuje historię). */
export function DeleteHabitDialog({ habit, onOpenChange, onDone }: DeleteHabitDialogProps) {
  const remove = useDeleteHabit()
  const archive = useArchiveHabit()
  const pending = archive.isPending

  return (
    <AlertDialog open={habit !== null} onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Usunąć nawyk „{habit?.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            Historia odhaczeń zostanie usunięta. Jeśli chcesz tylko przestać go śledzić, zarchiwizuj go.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Anuluj</AlertDialogCancel>
          <Button
            variant="outline"
            loading={pending}
            loadingText="Archiwizowanie…"
            onClick={() => {
              if (!habit) return
              archive.mutate(
                { id: habit.id },
                {
                  onSuccess: () => {
                    onOpenChange(false)
                    onDone?.()
                  },
                  onError: () => toast.error('Nie udało się zarchiwizować nawyku.'),
                  onSettled: () => onOpenChange(false),
                },
              )
            }}
          >
            Archiwizuj
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => {
              if (!habit) return
              // Optymistycznie: nawyk znika od razu, dialog zamyka się bez czekania na serwer.
              remove.mutate({ id: habit.id })
              onOpenChange(false)
              onDone?.()
            }}
          >
            Usuń
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
