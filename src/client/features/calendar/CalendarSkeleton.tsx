import { Skeleton } from '@/client/components/atoms/Skeleton'

export function CalendarSkeleton() {
  return (
    <div role="status" aria-label="Wczytywanie kalendarza" className="flex flex-col gap-3">
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-[320px] w-full" />
    </div>
  )
}
