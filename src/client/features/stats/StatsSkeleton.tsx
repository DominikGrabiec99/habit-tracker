import { Skeleton } from '@/client/components/atoms/Skeleton'

export function StatsSkeleton() {
  return (
    <div role="status" aria-label="Wczytywanie statystyk" className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[116px] w-full rounded-card" />
        ))}
      </div>
      <Skeleton className="h-[240px] w-full rounded-card" />
      <Skeleton className="h-[220px] w-full rounded-card" />
    </div>
  )
}
