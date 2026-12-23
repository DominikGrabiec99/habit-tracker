import { HABIT_COLOR_SWATCHES } from '@/client/features/habits/catalog'
import type { HabitColorKey } from '@/shared/habits'
import type { TagDto } from '@/shared/schemas/tasks'

/** Chip tagu: kolorowa kropka + tekst w kolorze foreground (kontrast niezależny od koloru tagu). */
export function TagChip({ tag }: { tag: TagDto }) {
  const color = HABIT_COLOR_SWATCHES[tag.color as HabitColorKey]?.color ?? '#5C5F63'
  return (
    <span className="inline-flex items-center gap-1 text-xs text-foreground">
      <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: color }} />
      {tag.name}
    </span>
  )
}
