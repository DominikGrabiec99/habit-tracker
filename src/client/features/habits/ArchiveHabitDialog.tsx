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

export function ArchiveHabitDialog({
  name,
  open,
  onOpenChange,
  onConfirm,
  pending,
}: {
  name: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  pending: boolean
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Zarchiwizować „{name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            Historia zostanie zachowana. Nawyk zniknie z ekranu Dziś; przywrócisz go w sekcji Zarchiwizowane.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Anuluj</AlertDialogCancel>
          <Button variant="destructive" onClick={onConfirm} loading={pending} loadingText="Archiwizowanie…">
            Archiwizuj
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
