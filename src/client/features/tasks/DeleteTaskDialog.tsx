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

export function DeleteTaskDialog({
  open,
  onOpenChange,
  onConfirm,
  pending,
  hasSubtasks,
  recurring,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  pending: boolean
  hasSubtasks: boolean
  recurring: boolean
}) {
  const notes = [hasSubtasks ? 'Podzadania też zostaną usunięte.' : null, recurring ? 'Powtarzanie zostanie zakończone.' : null].filter(Boolean)
  return (
    <AlertDialog open={open} onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Usunąć zadanie?</AlertDialogTitle>
          <AlertDialogDescription>{notes.length > 0 ? notes.join(' ') : 'Tej operacji nie można cofnąć.'}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Anuluj</AlertDialogCancel>
          <Button variant="destructive" onClick={onConfirm} loading={pending} loadingText="Usuwanie…">
            Usuń
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
