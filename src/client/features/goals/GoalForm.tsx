import { useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { ToggleGroup, ToggleGroupItem } from '@/client/components/atoms/ToggleGroup'
import { FormField } from '@/client/components/molecules/FormField'
import { SelectField } from '@/client/components/molecules/SelectField'
import { GOAL_TITLE_MAX, GOAL_UNIT_MAX, periodStartFor } from '@/shared/goals'
import type { GoalInput, GoalPeriod, GoalSource } from '@/shared/schemas/goals'
import { formatPeriodTitle, PERIOD_LABEL } from './format'
import { validateGoalForm, type GoalFormErrors, type GoalFormValues } from './goalFormModel'

export interface GoalFormProps {
  initialValues: GoalFormValues
  /** Dzień odniesienia do przeliczania początku okresu przy zmianie okresu (tylko tworzenie). */
  anchorDay: string
  editing: boolean
  /** Cele z okresu bezpośrednio wyżej, które mogą być nadrzędne. */
  parents: { id: number; title: string }[]
  habits: { id: number; name: string }[]
  pending: boolean
  serverErrors: GoalFormErrors
  submitLabel: string
  onSubmit: (input: GoalInput) => void
  /** Zadania podpięte do celu (tylko edycja celu ze źródłem „zadania”). */
  tasksSlot?: ReactNode
  actionsSlot?: ReactNode
  /** Okres zmieniony w formularzu — rodzic pobiera cele nadrzędne dla nowego okresu. */
  onPeriodChange: (period: GoalPeriod, periodStart: string) => void
}

const SOURCES: { value: GoalSource; label: string }[] = [
  { value: 'manual', label: 'Ręcznie' },
  { value: 'habit', label: 'Nawyk' },
  { value: 'tasks', label: 'Zadania' },
]

export function GoalForm({
  initialValues,
  anchorDay,
  editing,
  parents,
  habits,
  pending,
  serverErrors,
  submitLabel,
  onSubmit,
  tasksSlot,
  actionsSlot,
  onPeriodChange,
}: GoalFormProps) {
  const [values, setValues] = useState<GoalFormValues>(initialValues)
  const [clientErrors, setClientErrors] = useState<GoalFormErrors>({})
  const errors: GoalFormErrors = { ...serverErrors, ...clientErrors }
  const patch = (next: Partial<GoalFormValues>) => {
    setValues((v) => ({ ...v, ...next }))
    setClientErrors({})
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    const result = validateGoalForm(values)
    if ('errors' in result) setClientErrors(result.errors)
    else {
      setClientErrors({})
      onSubmit(result.input)
    }
  }

  const changePeriod = (period: GoalPeriod) => {
    const periodStart = periodStartFor(period, anchorDay)
    patch({ period, periodStart, parentId: '' })
    onPeriodChange(period, periodStart)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <fieldset className="flex min-w-0 flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Okres</legend>
        <ToggleGroup type="single" value={values.period} aria-label="Okres celu" disabled={editing} onValueChange={(v) => v && changePeriod(v as GoalPeriod)}>
          {(['month', 'week', 'day'] as const).map((p) => (
            <ToggleGroupItem key={p} value={p}>
              {PERIOD_LABEL[p]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-sm text-muted-foreground">{formatPeriodTitle(values.period, values.periodStart)}</p>
        {errors['periodStart'] || errors['period'] ? (
          <p role="alert" className="text-sm text-destructive">
            {errors['periodStart'] ?? errors['period']}
          </p>
        ) : null}
      </fieldset>

      <FormField label="Tytuł" value={values.title} onChange={(e) => patch({ title: e.target.value })} error={errors['title']} maxLength={GOAL_TITLE_MAX} autoComplete="off" />

      <div className="grid grid-cols-2 gap-2">
        <FormField
          label="Cel liczbowy"
          inputMode="decimal"
          value={values.targetValue}
          onChange={(e) => patch({ targetValue: e.target.value })}
          error={errors['targetValue']}
          placeholder="np. 5"
          autoComplete="off"
        />
        <FormField label="Jednostka" value={values.unit} onChange={(e) => patch({ unit: e.target.value })} error={errors['unit']} maxLength={GOAL_UNIT_MAX} placeholder="np. km" autoComplete="off" />
      </div>

      <fieldset className="flex min-w-0 flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Źródło postępu</legend>
        <ToggleGroup type="single" value={values.source} aria-label="Źródło postępu" onValueChange={(v) => v && patch({ source: v as GoalSource })}>
          {SOURCES.map((s) => (
            <ToggleGroupItem key={s.value} value={s.value}>
              {s.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-sm text-muted-foreground">
          {values.source === 'manual'
            ? 'Wartość zmieniasz ręcznie na liście celów. Bez celu liczbowego postęp wynika z celów podrzędnych albo z odhaczenia.'
            : values.source === 'habit'
              ? 'Liczba zaliczonych dni nawyku w okresie celu.'
              : 'Zrobione zadania podpięte do celu (pole „Cel” w zadaniu). Bez celu liczbowego: zrobione / wszystkie.'}
        </p>
      </fieldset>

      {values.source === 'manual' ? (
        <FormField label="Obecna wartość" inputMode="decimal" value={values.currentValue} onChange={(e) => patch({ currentValue: e.target.value })} error={errors['currentValue']} placeholder="0" autoComplete="off" />
      ) : null}

      {values.source === 'habit' ? (
        <SelectField label="Nawyk" value={values.habitId} onChange={(e) => patch({ habitId: e.target.value })} error={errors['habitId']} hint={habits.length === 0 ? 'Nie masz jeszcze aktywnych nawyków.' : undefined}>
          <option value="">Wybierz nawyk</option>
          {habits.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </SelectField>
      ) : null}

      {values.source === 'tasks' ? tasksSlot : null}

      {values.period !== 'month' ? (
        <SelectField
          label="Cel nadrzędny"
          value={values.parentId}
          onChange={(e) => patch({ parentId: e.target.value })}
          error={errors['parentId']}
          hint={parents.length === 0 ? `Brak celów ${values.period === 'week' ? 'miesiąca' : 'tygodnia'} do wyboru.` : undefined}
        >
          <option value="">Brak</option>
          {parents.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </SelectField>
      ) : null}

      {errors['form'] ? (
        <p role="alert" className="text-sm text-destructive">
          {errors['form']}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" loading={pending} loadingText="Zapisywanie…">
        {submitLabel}
      </Button>
      {actionsSlot}
    </form>
  )
}
