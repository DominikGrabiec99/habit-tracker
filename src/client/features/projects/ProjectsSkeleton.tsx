import { Skeleton } from '@/client/components/atoms/Skeleton'

export function ProjectsSkeleton() {
  return (
    <div role="status" aria-label="Wczytywanie projektów" className="flex flex-col gap-3">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-[112px] w-full rounded-card" />
      ))}
    </div>
  )
}
