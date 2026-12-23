import { useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Label } from '@/client/components/atoms/Label'
import { Textarea } from '@/client/components/atoms/Textarea'
import { FormField } from '@/client/components/molecules/FormField'
import { SelectField } from '@/client/components/molecules/SelectField'
import { PROJECT_DESCRIPTION_MAX, PROJECT_NAME_MAX, PROJECT_STATUSES } from '@/shared/projects'
import type { ProjectInput } from '@/shared/schemas/projects'
import { PROJECT_STATUS_LABELS } from './format'
import { emptyProjectFormValues, validateProjectForm, type ProjectFormErrors, type ProjectFormValues } from './projectFormModel'

export interface ProjectFormProps {
  initialValues?: ProjectFormValues
  pending: boolean
  serverErrors: ProjectFormErrors
  submitLabel: string
  onSubmit: (input: ProjectInput) => void
  actionsSlot?: ReactNode
}

export function ProjectForm({ initialValues, pending, serverErrors, submitLabel, onSubmit, actionsSlot }: ProjectFormProps) {
  const [values, setValues] = useState<ProjectFormValues>(initialValues ?? emptyProjectFormValues())
  const [clientErrors, setClientErrors] = useState<ProjectFormErrors>({})
  const errors: ProjectFormErrors = { ...serverErrors, ...clientErrors }
  const patch = (next: Partial<ProjectFormValues>) => {
    setValues((v) => ({ ...v, ...next }))
    setClientErrors({})
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    const result = validateProjectForm(values)
    if ('errors' in result) setClientErrors(result.errors)
    else {
      setClientErrors({})
      onSubmit(result.input)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <FormField label="Nazwa" value={values.name} onChange={(e) => patch({ name: e.target.value })} error={errors['name']} maxLength={PROJECT_NAME_MAX} autoComplete="off" />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="project-description">Opis</Label>
        <Textarea
          id="project-description"
          value={values.description}
          maxLength={PROJECT_DESCRIPTION_MAX}
          onChange={(e) => patch({ description: e.target.value })}
          aria-invalid={errors['description'] ? true : undefined}
        />
        {errors['description'] ? (
          <p role="alert" className="text-sm text-destructive">
            {errors['description']}
          </p>
        ) : null}
      </div>
      <FormField label="Termin" type="date" value={values.dueDate} onChange={(e) => patch({ dueDate: e.target.value })} error={errors['dueDate']} clearLabel="Wyczyść termin" onClear={() => patch({ dueDate: '' })} />
      <SelectField label="Status" value={values.status} onChange={(e) => patch({ status: e.target.value as ProjectFormValues['status'] })} error={errors['status']}>
        {PROJECT_STATUSES.map((s) => (
          <option key={s} value={s}>
            {PROJECT_STATUS_LABELS[s]}
          </option>
        ))}
      </SelectField>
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
