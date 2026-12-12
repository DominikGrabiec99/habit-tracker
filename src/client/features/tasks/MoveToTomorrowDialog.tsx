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
import { formatTasks } from './format'

export function MoveToTomorrowDialog({
  count,
  atLeast = false,
  open,
  onOpenChange,
  onConfirm,
  pending,
}: {
  count: number
  /** Lista zaległych jest ucięta limitem — faktycznie przeniesiemy co najmniej `count`. */
  atLeast?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  pending: boolean
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Przenieść {atLeast ? 'co najmniej ' : ''}{formatTasks(count)} na jutro?</AlertDialogTitle>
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
