import { Skeleton } from '@/client/components/atoms/Skeleton'

export function TodaySkeleton() {
  return (
    <div role="status" aria-label="Wczytywanie ekranu Dziś" className="flex flex-col gap-4">
      <Skeleton className="h-8 w-full" />
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[104px] rounded-card" />
        ))}
      </div>
      <Skeleton className="mt-2 h-6 w-24" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-card" />
        ))}
      </div>
    </div>
  )
}
