import { ListTodo, Repeat } from 'lucide-react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/client/components/organisms/Sheet'

export interface AddMenuSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onPick: (kind: 'task' | 'habit') => void
}

/** Wybór „Zadanie” / „Nawyk” po dotknięciu przycisku Dodaj na ekranie Dziś. */
export function AddMenuSheet({ open, onOpenChange, onPick }: AddMenuSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Dodaj</SheetTitle>
          <SheetDescription className="sr-only">Wybierz, co chcesz dodać.</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-3">
          <Button variant="outline" size="lg" className="w-full justify-start" onClick={() => onPick('task')}>
            <Icon icon={ListTodo} size={20} />
            Zadanie
          </Button>
          <Button variant="outline" size="lg" className="w-full justify-start" onClick={() => onPick('habit')}>
            <Icon icon={Repeat} size={20} />
            Nawyk
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
