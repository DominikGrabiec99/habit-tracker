import { useQuery } from '@tanstack/react-query'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/client/components/organisms/Sheet'
import { isApiError } from '@/client/lib/api'
import { HabitFormSheet } from './HabitFormSheet'
import { habitDetailQueryOptions } from './queries'

/** Edycja nawyku znanego tylko z id (np. z ekranu Dziś): pobiera szczegóły, potem otwiera `HabitFormSheet`. */
export function EditHabitSheet({ habitId, onClose }: { habitId: number | null; onClose: () => void }) {
  const query = useQuery({ ...habitDetailQueryOptions(habitId ?? 0), enabled: habitId !== null })
  const habit = query.data?.habit

  if (habitId === null) return null
  if (habit) return <HabitFormSheet open onOpenChange={(open) => !open && onClose()} habit={habit} />
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Edytuj nawyk</SheetTitle>
          <SheetDescription className="sr-only">Wczytywanie danych nawyku.</SheetDescription>
        </SheetHeader>
        {query.isError ? (
          <ErrorState
            message={isApiError(query.error) && query.error.isNetwork ? 'Brak połączenia z internetem.' : 'Nie udało się wczytać nawyku.'}
            onRetry={() => void query.refetch()}
            retrying={query.isFetching}
          />
        ) : (
          <div aria-busy="true" aria-label="Wczytywanie nawyku" className="flex flex-col gap-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
