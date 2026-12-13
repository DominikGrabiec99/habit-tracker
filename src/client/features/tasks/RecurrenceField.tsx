import { Label } from '@/client/components/atoms/Label'
import { ToggleGroup, ToggleGroupItem } from '@/client/components/atoms/ToggleGroup'
import { DAY_TOGGLE_PL } from '@/client/features/habits/format'
import { cn } from '@/client/lib/utils'
import { suggestRecurrence, type RecurrenceKind, type TaskFormValues } from './taskFormModel'

const OPTIONS: { value: RecurrenceKind; label: string }[] = [
  { value: 'none', label: 'Nie' },
  { value: 'daily', label: 'Codziennie' },
  { value: 'weekly', label: 'Co tydzień' },
  { value: 'weekdays', label: 'Wybrane dni' },
  { value: 'monthly', label: 'Co miesiąc' },
]

const WEEKDAYS_LONG = ['w każdy poniedziałek', 'w każdy wtorek', 'w każdą środę', 'w każdy czwartek', 'w każdy piątek', 'w każdą sobotę', 'w każdą niedzielę']

export interface RecurrenceFieldProps {
  values: TaskFormValues
  onChange: (values: TaskFormValues) => void
  error?: string
}

export function RecurrenceField({ values, onChange, error }: RecurrenceFieldProps) {
  const hasDate = values.date !== ''
  const disabled = !hasDate && values.recurrence === 'none'
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="task-recurrence">Powtarzanie</Label>
      <select
        id="task-recurrence"
        value={values.recurrence}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        onChange={(e) => onChange(suggestRecurrence(values, e.target.value as RecurrenceKind))}
        className={cn(
          'h-[52px] w-full rounded-ctl border border-input bg-card px-3.5 text-base text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive',
        )}
      >
        {OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {values.recurrence === 'weekdays' ? (
        <ToggleGroup
          type="multiple"
          value={values.weekdays.map(String)}
          aria-label="Dni powtarzania"
          onValueChange={(v) => onChange({ ...values, weekdays: v.map(Number).sort((a, b) => a - b) })}
        >
          {DAY_TOGGLE_PL.map((label, i) => (
            <ToggleGroupItem key={label} value={String(i)} className="px-0">
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}
      {values.recurrence === 'weekly' ? <p className="text-sm text-muted-foreground">Powtarza się {WEEKDAYS_LONG[values.weeklyDay]}.</p> : null}
      {values.recurrence === 'monthly' ? (
        <p className="text-sm text-muted-foreground">Powtarza się {values.monthDay}. dnia miesiąca (w krótszych miesiącach — ostatniego dnia).</p>
      ) : null}
      {disabled ? <p className="text-sm text-muted-foreground">Powtarzanie wymaga daty.</p> : null}
      {values.recurrence !== 'none' ? (
        <p className="text-sm text-muted-foreground">Następne zadanie pojawi się po odhaczeniu bieżącego.</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
