import type { HabitDetailResponse } from '@/shared/schemas/habits'
import { formatPercent, formatStreak } from './format'

export function HabitStats({ stats }: { stats: HabitDetailResponse['stats'] }) {
  const items = [
    { label: 'obecna seria', value: stats.unit === 'weeks' ? formatStreak(stats.currentStreak, 'weeks') : String(stats.currentStreak) },
    { label: 'najdłuższa seria', value: stats.unit === 'weeks' ? formatStreak(stats.longestStreak, 'weeks') : String(stats.longestStreak) },
    { label: 'realizacja', value: formatPercent(stats.completionRate) },
  ]
  return (
    <dl className="grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
      {items.map((item) => (
        <div key={item.label} className="flex flex-col-reverse gap-0.5">
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="font-display text-[22px] font-bold leading-tight">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}
