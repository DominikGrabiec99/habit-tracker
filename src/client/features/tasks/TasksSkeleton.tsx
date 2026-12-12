import { Skeleton } from '@/client/components/atoms/Skeleton'

export function TasksSkeleton() {
  return (
    <div role="status" aria-label="Wczytywanie zadań" className="flex flex-col gap-4">
      <Skeleton className="h-11 w-2/3" />
      <Skeleton className="h-6 w-24" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-card" />
        ))}
      </div>
    </div>
  )
}
