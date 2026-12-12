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

export function DeleteGoalDialog({
  open,
  onOpenChange,
  onConfirm,
  pending,
  hasChildren,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  pending: boolean
  hasChildren: boolean
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Usunąć cel?</AlertDialogTitle>
          <AlertDialogDescription>
            {hasChildren ? 'Cele podrzędne i podpięte zadania zostaną zachowane, ale przestaną być częścią tego celu.' : 'Podpięte zadania zostaną zachowane. Tej operacji nie można cofnąć.'}
          </AlertDialogDescription>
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
