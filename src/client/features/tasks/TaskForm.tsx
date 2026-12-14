import { useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Label } from '@/client/components/atoms/Label'
import { Textarea } from '@/client/components/atoms/Textarea'
import { ToggleGroup, ToggleGroupItem } from '@/client/components/atoms/ToggleGroup'
import { FormField } from '@/client/components/molecules/FormField'
import { SelectField } from '@/client/components/molecules/SelectField'
import { formatPeriodTitle } from '@/client/features/goals/format'
import type { GoalOption } from '@/shared/schemas/goals'
import { PROJECT_STATUS_LABELS } from '@/shared/projects'
import type { ProjectDto } from '@/shared/schemas/projects'
import type { TagDto, TaskInput } from '@/shared/schemas/tasks'
import { TASK_NOTES_MAX } from '@/shared/tasks'
import { RecurrenceField } from './RecurrenceField'
import { TagPicker } from './TagPicker'
import { emptyTaskFormValues, validateTaskForm, type TaskFormErrors, type TaskFormValues } from './taskFormModel'

export interface TaskFormProps {
  initialValues?: TaskFormValues
  tags: TagDto[]
  /** Otwarte cele do podpięcia (pole „Cel”). */
  goals: GoalOption[]
  /** Projekty do przypisania (pole „Projekt”). */
  projects: Pick<ProjectDto, 'id' | 'name' | 'status'>[]
  pending: boolean
  serverErrors: TaskFormErrors
  submitLabel: string
  onSubmit: (input: TaskInput) => void
  /** Podzadania (tylko w edycji) — renderowane między powtarzaniem a przyciskami. */
  subtasksSlot: ReactNode
  /** Dodatkowe przyciski pod „Zapisz” („Na jutro”, „Usuń”). */
  actionsSlot?: ReactNode
}

export function TaskForm({ initialValues, tags, goals, projects, pending, serverErrors, submitLabel, onSubmit, subtasksSlot, actionsSlot }: TaskFormProps) {
  const [values, setValues] = useState<TaskFormValues>(initialValues ?? emptyTaskFormValues())
  const [clientErrors, setClientErrors] = useState<TaskFormErrors>({})
  const errors: TaskFormErrors = { ...serverErrors, ...clientErrors }
  const patch = (next: Partial<TaskFormValues>) => {
    setValues((v) => ({ ...v, ...next }))
    setClientErrors({})
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    const result = validateTaskForm(values)
    if ('errors' in result) setClientErrors(result.errors)
    else {
      setClientErrors({})
      onSubmit(result.input)
    }
  }

  const hasDate = values.date !== ''
  const hasTime = values.startTime !== ''

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <FormField label="Tytuł" value={values.title} onChange={(e) => patch({ title: e.target.value })} error={errors['title']} maxLength={200} autoComplete="off" />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="task-notes">Notatki</Label>
        <Textarea id="task-notes" value={values.notes} maxLength={TASK_NOTES_MAX} onChange={(e) => patch({ notes: e.target.value })} aria-invalid={errors['notes'] ? true : undefined} />
        {errors['notes'] ? (
          <p role="alert" className="text-sm text-destructive">
            {errors['notes']}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <FormField
          label="Data"
          type="date"
          value={values.date}
          onChange={(e) => {
            const date = e.target.value
            patch(date === '' ? { date, startTime: '', durationMin: '', recurrence: 'none' } : { date })
          }}
          error={errors['date']}
        />
        {hasDate ? (
          <Button variant="ghost" className="self-start" onClick={() => patch({ date: '', startTime: '', durationMin: '', recurrence: 'none' })}>
            Wyczyść datę
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
        <FormField
          label="Godzina"
          type="time"
          value={values.startTime}
          disabled={!hasDate}
          onChange={(e) => patch(e.target.value === '' ? { startTime: '', durationMin: '' } : { startTime: e.target.value })}
          error={errors['startTime']}
        />
        <FormField
          label="Czas trwania (min)"
          type="number"
          inputMode="numeric"
          min={5}
          max={1440}
          value={values.durationMin}
          disabled={!hasTime}
          onChange={(e) => patch({ durationMin: e.target.value })}
          error={errors['durationMin']}
        />
      </div>

      <fieldset className="flex min-w-0 flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Priorytet</legend>
        <ToggleGroup type="single" value={values.priority} aria-label="Priorytet" onValueChange={(v) => v && patch({ priority: v as 'normal' | 'high' })}>
          <ToggleGroupItem value="normal">Normalny</ToggleGroupItem>
          <ToggleGroupItem value="high">Pilne</ToggleGroupItem>
        </ToggleGroup>
      </fieldset>

      <TagPicker tags={tags} selected={values.tagIds} onChange={(tagIds) => patch({ tagIds })} error={errors['tagIds']} />

      <RecurrenceField
        values={values}
        onChange={(next) => {
          setValues(next)
          setClientErrors({})
        }}
        error={errors['recurrence'] ?? errors['recurrence.days']}
      />

      {goals.length > 0 || values.goalId !== '' ? (
        <SelectField label="Cel" value={values.goalId} onChange={(e) => patch({ goalId: e.target.value })} error={errors['goalId']}>
          <option value="">Bez celu</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title} ({formatPeriodTitle(g.period, g.periodStart)})
            </option>
          ))}
        </SelectField>
      ) : null}

      {projects.length > 0 || values.projectId !== '' ? (
        <SelectField label="Projekt" value={values.projectId} onChange={(e) => patch({ projectId: e.target.value })} error={errors['projectId']}>
          <option value="">Bez projektu</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.status === 'active' ? p.name : `${p.name} (${PROJECT_STATUS_LABELS[p.status].toLowerCase()})`}
            </option>
          ))}
        </SelectField>
      ) : null}

      {subtasksSlot}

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
