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
    </div>
  )
}
