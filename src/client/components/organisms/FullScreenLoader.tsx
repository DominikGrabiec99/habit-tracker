import { Skeleton } from '@/client/components/atoms/Skeleton'

export function FullScreenLoader() {
  return (
    <div role="status" aria-label="Ładowanie" className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-4 pt-8">
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-5 w-56" />
      <Skeleton className="mt-4 h-40 w-full" />
    </div>
  )
}
