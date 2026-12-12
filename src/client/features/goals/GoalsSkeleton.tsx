import { Skeleton } from '@/client/components/atoms/Skeleton'

export function GoalsSkeleton() {
  return (
    <div role="status" aria-label="Wczytywanie celów" className="flex flex-col gap-3">
      <Skeleton className="h-[96px] w-full rounded-card" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-[92px] w-full rounded-card" />
      ))}
    </div>
  )
}
