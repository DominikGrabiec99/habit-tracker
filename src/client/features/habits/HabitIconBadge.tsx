import { Icon } from '@/client/components/atoms/Icon'
import { cn } from '@/client/lib/utils'
import { habitColorHex, habitIcon } from './catalog'

/** Kafelek z ikoną nawyku; kolor nawyku występuje tylko tutaj (stan „zrobione” zawsze w kolorze primary). */
export function HabitIconBadge({ icon, color, size = 40, className }: { icon: string; color: string; size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex shrink-0 items-center justify-center rounded-ctl text-white', className)}
      style={{ backgroundColor: habitColorHex(color), width: size, height: size }}
    >
      <Icon icon={habitIcon(icon)} size={Math.round(size * 0.5)} />
    </span>
  )
}
