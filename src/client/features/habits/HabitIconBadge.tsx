import { Check } from 'lucide-react'
import { Icon } from '@/client/components/atoms/Icon'
import { readableTextColor } from '@/client/lib/color'
import { cn } from '@/client/lib/utils'
import { isSingleEmoji } from '@/shared/habits'
import { habitColor, habitIcon } from './catalog'

/**
 * Kafelek z ikoną nawyku (lucide albo emoji); kolor nawyku występuje tylko tutaj (stan „zrobione” zawsze w kolorze primary).
 * Pod emoji tło jest tylko lekko zabarwione, a kolor niesie ramka — wielobarwny znak pozostaje czytelny.
 */
export function HabitIconBadge({ icon, color, size = 40, className }: { icon: string; color: string; size?: number; className?: string }) {
  const lucide = habitIcon(icon)
  const emoji = !lucide && isSingleEmoji(icon)
  const tint = habitColor(color)
  const custom = color.startsWith('#')
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex shrink-0 items-center justify-center rounded-ctl leading-none text-(--habit-foreground)', emoji && 'border-2', custom && !emoji && 'ring-1 ring-border', className)}
      style={{
        backgroundColor: emoji ? `color-mix(in srgb, ${tint} 18%, var(--card))` : tint,
        borderColor: emoji ? tint : undefined,
        // Własny kolor bywa dowolnie jasny lub ciemny — kolor ikony dobieramy z luminancji.
        color: custom ? readableTextColor(color) : undefined,
        width: size,
        height: size,
      }}
    >
      {emoji ? <span style={{ fontSize: Math.round(size * 0.55) }}>{icon}</span> : <Icon icon={lucide ?? Check} size={Math.round(size * 0.5)} />}
    </span>
  )
}
