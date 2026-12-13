import { useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { ToggleGroup, ToggleGroupItem } from '@/client/components/atoms/ToggleGroup'
import { FormField } from '@/client/components/molecules/FormField'
import { Stepper } from '@/client/components/molecules/Stepper'
import { cn } from '@/client/lib/utils'
import { HABIT_COLORS, HABIT_ICONS } from '@/shared/habits'
import type { HabitInput } from '@/shared/schemas/habits'
import { HABIT_COLOR_SWATCHES, HABIT_ICON_COMPONENTS } from './catalog'
import { DAY_TOGGLE_PL } from './format'
import { NUTRITION_TEMPLATES, applyNutritionTemplate } from './templates'
import { emptyFormValues, validateHabitForm, type HabitFormErrors, type HabitFormValues } from './habitFormModel'

function Group({ legend, error, hint, children }: { legend: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      {children}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
    </fieldset>
  )
}

export interface HabitFormProps {
  initialValues?: HabitFormValues
  editing: boolean
  pending: boolean
  /** Błędy z serwera (pole → komunikat) oraz ogólny komunikat. */
  serverErrors: HabitFormErrors
  categories: string[]
  submitLabel: string
  onSubmit: (input: HabitInput) => void
  /** Przycisk „Archiwizuj” widoczny tylko w edycji. */
  archiveSlot?: ReactNode
}

export function HabitForm({ initialValues, editing, pending, serverErrors, categories, submitLabel, onSubmit, archiveSlot }: HabitFormProps) {
  const [values, setValues] = useState<HabitFormValues>(initialValues ?? emptyFormValues())
  const [clientErrors, setClientErrors] = useState<HabitFormErrors>({})
  const errors: HabitFormErrors = { ...serverErrors, ...clientErrors }
  const set = <K extends keyof HabitFormValues>(key: K, value: HabitFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    setClientErrors({})
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    const result = validateHabitForm(values)
    if ('errors' in result) setClientErrors(result.errors)
    else {
      setClientErrors({})
      onSubmit(result.input)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {editing ? null : (
        <Group legend="Szybki start: żywienie">
          <div className="flex flex-wrap gap-2">
            {NUTRITION_TEMPLATES.map((template) => (
              <Button
                key={template.id}
                variant="outline"
                onClick={() => {
                  setValues((v) => applyNutritionTemplate(v, template))
                  setClientErrors({})
                }}
              >
                {template.name}
              </Button>
            ))}
          </div>
        </Group>
      )}

      <FormField label="Nazwa" value={values.name} onChange={(e) => set('name', e.target.value)} error={errors['name']} maxLength={60} autoComplete="off" />

      <Group legend="Typ" hint={editing ? 'Typu nie można zmienić po utworzeniu nawyku.' : undefined}>
        <ToggleGroup type="single" value={values.type} disabled={editing} aria-label="Typ nawyku" onValueChange={(v) => v && set('type', v as HabitFormValues['type'])}>
          <ToggleGroupItem value="bool">Tak/nie</ToggleGroupItem>
          <ToggleGroupItem value="quantity">Ilościowy</ToggleGroupItem>
        </ToggleGroup>
      </Group>

      {values.type === 'quantity' ? (
        <div className="grid grid-cols-3 gap-2">
          <FormField label="Cel" inputMode="decimal" value={values.target} onChange={(e) => set('target', e.target.value)} error={errors['target']} />
          <FormField label="Jednostka" value={values.unit} onChange={(e) => set('unit', e.target.value)} error={errors['unit']} maxLength={12} placeholder="ml" />
          <FormField label="Krok" inputMode="decimal" value={values.step} onChange={(e) => set('step', e.target.value)} error={errors['step']} />
        </div>
      ) : null}

      <Group legend="Harmonogram" error={errors['schedule.days'] ?? errors['schedule.times'] ?? errors['schedule']}>
        <ToggleGroup
          type="single"
          value={values.scheduleType}
          aria-label="Harmonogram"
          onValueChange={(v) => v && set('scheduleType', v as HabitFormValues['scheduleType'])}
        >
          <ToggleGroupItem value="daily">Codziennie</ToggleGroupItem>
          <ToggleGroupItem value="weekdays">Wybrane dni</ToggleGroupItem>
          <ToggleGroupItem value="per_week">X razy w tyg.</ToggleGroupItem>
        </ToggleGroup>
        {values.scheduleType === 'weekdays' ? (
          <ToggleGroup
            type="multiple"
            value={values.days.map(String)}
            aria-label="Dni tygodnia"
            className="mt-2"
            onValueChange={(v) =>
              set(
                'days',
                v.map(Number).sort((a, b) => a - b),
              )
            }
          >
            {DAY_TOGGLE_PL.map((label, i) => (
              <ToggleGroupItem key={label} value={String(i)} className="px-0">
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null}
        {values.scheduleType === 'per_week' ? (
          <Stepper
            className="mt-2"
            value={`${values.times}×`}
            decrementLabel="Mniej razy w tygodniu"
            incrementLabel="Więcej razy w tygodniu"
            decrementDisabled={values.times <= 1}
            incrementDisabled={values.times >= 6}
            onDecrement={() => set('times', Math.max(1, values.times - 1))}
            onIncrement={() => set('times', Math.min(6, values.times + 1))}
          />
        ) : null}
      </Group>

      <div className="flex flex-col gap-1.5">
        <FormField
          label="Przypomnienie (opcjonalnie)"
          type="time"
          value={values.reminderTime}
          onChange={(e) => set('reminderTime', e.target.value)}
          error={errors['reminderTime']}
          hint="Powiadomienie push pojawi się po włączeniu powiadomień w Ustawieniach."
        />
        {values.reminderTime ? (
          <Button variant="ghost" className="self-start" onClick={() => set('reminderTime', '')}>
            Usuń przypomnienie
          </Button>
        ) : null}
      </div>

      <Group legend="Ikona" error={errors['icon']}>
        <div role="group" aria-label="Ikona nawyku" className="grid grid-cols-5 gap-2">
          {HABIT_ICONS.map((key) => {
            const { icon, label } = HABIT_ICON_COMPONENTS[key]
            const selected = values.icon === key
            return (
              <button
                key={key}
                type="button"
                aria-label={label}
                aria-pressed={selected}
                onClick={() => set('icon', key)}
                className={cn(
                  'flex size-11 items-center justify-center justify-self-center rounded-ctl border outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:bg-muted',
                )}
              >
                <Icon icon={icon} size={20} />
              </button>
            )
          })}
        </div>
      </Group>

      <Group legend="Kolor" error={errors['color']}>
        <div role="group" aria-label="Kolor nawyku" className="flex flex-wrap gap-2">
          {HABIT_COLORS.map((key) => {
            const { hex, label } = HABIT_COLOR_SWATCHES[key]
            const selected = values.color === key
            return (
              <button
                key={key}
                type="button"
                aria-label={label}
                aria-pressed={selected}
                onClick={() => set('color', key)}
                className={cn(
                  'flex size-11 items-center justify-center rounded-full border-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  selected ? 'border-foreground' : 'border-transparent',
                )}
              >
                <span className="size-7 rounded-full" style={{ backgroundColor: hex }} />
              </button>
            )
          })}
        </div>
      </Group>

      <div>
        <FormField
          label="Kategoria (opcjonalnie)"
          value={values.category}
          onChange={(e) => set('category', e.target.value)}
          error={errors['category']}
          list="habit-categories"
          maxLength={30}
          autoComplete="off"
        />
        <datalist id="habit-categories">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>

      {errors['form'] ? (
        <p role="alert" className="text-sm text-destructive">
          {errors['form']}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" loading={pending} loadingText="Zapisywanie…">
        {submitLabel}
      </Button>
      {archiveSlot}
    </form>
  )
}
