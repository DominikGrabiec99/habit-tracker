import { Progress } from '@/client/components/atoms/Progress'
import type { DayProgress as DayProgressData } from './dayProgressModel'

export function DayProgress({ progress }: { progress: DayProgressData }) {
  if (progress.total === 0) return null
  return (
    <section aria-label="Postęp dnia" className="mb-5 flex flex-col gap-2">
      <p className="text-[15px] font-semibold">
        {progress.done} z {progress.total}
      </p>
      <Progress value={progress.done} max={progress.total} aria-label="Postęp dnia" className="h-2" />
    </section>
  )
}
