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

function tasksWord(count: number): string {
  if (count === 1) return '1 zadanie'
  const mod10 = count % 10
  const mod100 = count % 100
  return mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14) ? `${count} zadania` : `${count} zadań`
}

export function MoveToTomorrowDialog({
  count,
  open,
  onOpenChange,
  onConfirm,
  pending,
}: {
  count: number
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  pending: boolean
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Przenieść {tasksWord(count)} na jutro?</AlertDialogTitle>
          <AlertDialogDescription>Niezrobione zadania z dzisiaj i zaległe dostaną jutrzejszą datę. Godziny zostaną bez zmian.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Anuluj</AlertDialogCancel>
          <Button onClick={onConfirm} loading={pending} loadingText="Przenoszenie…">
            Przenieś na jutro
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
