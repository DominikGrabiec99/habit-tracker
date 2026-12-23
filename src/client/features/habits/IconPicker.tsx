import { useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { FormField } from '@/client/components/molecules/FormField'
import { cn } from '@/client/lib/utils'
import { HABIT_ICONS, isSingleEmoji } from '@/shared/habits'
import { HABIT_ICON_COMPONENTS } from './catalog'

/** Tyle ikon widać przed „Pokaż więcej ikon”. */
const COLLAPSED = 20

const tile = (selected: boolean) =>
  cn(
    'flex size-11 items-center justify-center justify-self-center rounded-ctl border outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
    selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:bg-muted',
  )

/** Wybór ikony nawyku: ikona lucide z siatki albo jedno emoji z klawiatury telefonu. */
export function IconPicker({ value, onChange }: { value: string; onChange: (icon: string) => void }) {
  const [expanded, setExpanded] = useState(false)
  const custom = !(HABIT_ICONS as readonly string[]).includes(value)
  // Wybrana ikona spoza pierwszej porcji pozostaje widoczna także po zwinięciu.
  const visible = expanded ? HABIT_ICONS : HABIT_ICONS.filter((key, i) => i < COLLAPSED || key === value)

  return (
    <>
      <div role="group" aria-label="Ikona nawyku" className="grid grid-cols-5 gap-2">
        {custom && isSingleEmoji(value) ? (
          <button type="button" aria-label={`Emoji ${value}`} aria-pressed className={cn(tile(true), 'text-2xl')}>
            {value}
          </button>
        ) : null}
        {visible.map((key) => {
          const { icon, label } = HABIT_ICON_COMPONENTS[key]
          return (
            <button key={key} type="button" aria-label={label} aria-pressed={value === key} onClick={() => onChange(key)} className={tile(value === key)}>
              <Icon icon={icon} size={20} />
            </button>
          )
        })}
      </div>
      <Button variant="ghost" className="self-start" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
        {expanded ? 'Pokaż mniej ikon' : 'Pokaż więcej ikon'}
      </Button>
      <FormField
        label="lub wpisz emoji"
        value={custom ? value : ''}
        autoComplete="off"
        // Zaznaczenie całości: kolejne emoji zastępuje poprzednie zamiast się dopisywać.
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange(e.target.value.trim() || 'check')}
        error={custom && !isSingleEmoji(value) ? 'Wpisz dokładnie jedno emoji.' : undefined}
      />
    </>
  )
}
