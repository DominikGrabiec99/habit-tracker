import { Pipette } from 'lucide-react'
import { Icon } from '@/client/components/atoms/Icon'
import { readableTextColor } from '@/client/lib/color'
import { cn } from '@/client/lib/utils'
import { HABIT_COLORS } from '@/shared/habits'
import { HABIT_COLOR_SWATCHES } from './catalog'

const swatch = (selected: boolean) =>
  cn('flex size-11 items-center justify-center rounded-full border-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50', selected ? 'border-foreground' : 'border-transparent')

/** Kolor nawyku: paleta albo własny z systemowego pickera. */
export function ColorPicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  const custom = value.startsWith('#')
  return (
    <div role="group" aria-label="Kolor nawyku" className="flex flex-wrap gap-2">
      {HABIT_COLORS.map((key) => {
        const { color, label } = HABIT_COLOR_SWATCHES[key]
        return (
          <button key={key} type="button" aria-label={label} aria-pressed={value === key} onClick={() => onChange(key)} className={swatch(value === key)}>
            <span className="size-7 rounded-full" style={{ backgroundColor: color }} />
          </button>
        )
      })}
      {/* Przezroczysty natywny input przykrywa całe kółko: dotknięcie otwiera picker także na iOS. */}
      <label className={cn(swatch(custom), 'relative cursor-pointer has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50')}>
        <span
          aria-hidden="true"
          className={cn('flex size-7 items-center justify-center rounded-full', !custom && 'border border-dashed border-foreground')}
          style={custom ? { backgroundColor: value, color: readableTextColor(value) } : undefined}
        >
          <Icon icon={Pipette} size={16} />
        </span>
        <input
          type="color"
          aria-label={custom ? `Własny kolor (wybrany ${value})` : 'Własny kolor'}
          value={custom ? value : '#3b7fb5'}
          onChange={(e) => onChange(e.target.value)}
          className="absolute -inset-0.5 size-11 cursor-pointer opacity-0"
        />
      </label>
    </div>
  )
}
