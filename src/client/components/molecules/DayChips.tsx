import { useId } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Input } from '@/client/components/atoms/Input'
import { Label } from '@/client/components/atoms/Label'

export interface DayChipsProps {
  /** Nazwa grupy dla czytników ekranu, np. „Dzień planu”. */
  label: string
  /** Wybrany dzień `YYYY-MM-DD`. */
  value: string
  onChange: (day: string) => void
  /** Szybkie wybory (np. Dziś, Jutro); wybrany jest podświetlony. */
  options: { value: string; label: string; disabled?: boolean }[]
  /** Zakres pola daty (`YYYY-MM-DD`). */
  min: string
  max: string
  dateLabel?: string
  disabled?: boolean
}

/** Chipy szybkiego wyboru dnia + pole daty z ograniczonym zakresem. */
export function DayChips({ label, value, onChange, options, min, max, dateLabel = 'Inny dzień', disabled }: DayChipsProps) {
  const dateId = useId()
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <Button
            key={o.value}
            variant={value === o.value ? 'default' : 'outline'}
            aria-pressed={value === o.value}
            disabled={disabled || o.disabled}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </Button>
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={dateId}>{dateLabel}</Label>
        <Input
          id={dateId}
          type="date"
          value={value}
          min={min}
          max={max}
          disabled={disabled}
          onChange={(e) => {
            const next = e.target.value
            if (next >= min && next <= max) onChange(next)
          }}
        />
      </div>
    </div>
  )
}
