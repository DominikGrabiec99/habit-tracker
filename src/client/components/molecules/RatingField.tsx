import { useId } from 'react'
import { cn } from '@/client/lib/utils'

export interface RatingFieldProps {
  /** Widoczna etykieta grupy (np. „Nastrój”). */
  label: string
  value: number | null
  onChange: (value: number) => void
  /** Opisy skrajnych wartości pod skalą (np. „słaby” / „świetny”). */
  lowLabel?: string
  highLabel?: string
  error?: string
}

const VALUES = [1, 2, 3, 4, 5] as const

/** Skala 1–5 jako `radiogroup` (natywne radio, cele dotyku 44 px). */
export function RatingField({ label, value, onChange, lowLabel, highLabel, error }: RatingFieldProps) {
  const name = useId()
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-5 gap-2">
        {VALUES.map((n) => (
          <label
            key={n}
            className={cn(
              'relative flex min-h-11 cursor-pointer items-center justify-center rounded-ctl border text-base font-semibold select-none has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50',
              value === n ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:bg-muted',
            )}
          >
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              aria-label={`${label}: ${n} z 5`}
              className="absolute -inset-px cursor-pointer opacity-0"
            />
            <span aria-hidden="true">{n}</span>
          </label>
        ))}
      </div>
      {lowLabel || highLabel ? (
        <div aria-hidden="true" className="flex justify-between text-xs text-muted-foreground">
          <span>{lowLabel}</span>
          <span>{highLabel}</span>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}
