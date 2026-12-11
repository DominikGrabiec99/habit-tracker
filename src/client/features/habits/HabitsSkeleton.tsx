import { Skeleton } from '@/client/components/atoms/Skeleton'
import { Card } from '@/client/components/molecules/Card'

export function HabitsSkeleton() {
  return (
    <div role="status" aria-label="Wczytywanie nawyków" className="flex flex-col gap-4">
      <Card className="gap-4">
        <Skeleton className="h-11 w-2/3" />
        <Skeleton className="h-[130px] w-full" />
        <Skeleton className="h-12 w-full" />
      </Card>
      <div className="flex flex-col gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-card" />
        ))}
      </div>
    </div>
  )
}
