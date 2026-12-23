import { useState, type FormEvent } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { FormField } from '@/client/components/molecules/FormField'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/client/components/organisms/Sheet'
import { MILESTONE_TITLE_MAX } from '@/shared/projects'
import { milestoneInputSchema, type MilestoneDto } from '@/shared/schemas/projects'
import { formErrorsFrom } from './errors'
import { useAddMilestone, useDeleteMilestone, useUpdateMilestone } from './hooks'

export interface MilestoneSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: number
  /** Brak = dodawanie nowego kamienia milowego. */
  milestone?: MilestoneDto
}

export function MilestoneSheet({ open, onOpenChange, projectId, milestone }: MilestoneSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        {open ? <MilestoneSheetBody projectId={projectId} milestone={milestone} onOpenChange={onOpenChange} /> : null}
      </SheetContent>
    </Sheet>
  )
}

function MilestoneSheetBody({ projectId, milestone, onOpenChange }: Omit<MilestoneSheetProps, 'open'>) {
  const add = useAddMilestone(projectId)
  const update = useUpdateMilestone(projectId, milestone?.id ?? 0)
  const remove = useDeleteMilestone(projectId)
  const [title, setTitle] = useState(milestone?.title ?? '')
  const [dueDate, setDueDate] = useState(milestone?.dueDate ?? '')
  const [clientErrors, setClientErrors] = useState<Partial<Record<string, string>>>({})
  const errors = { ...formErrorsFrom(add.error ?? update.error ?? remove.error), ...clientErrors }
  const pending = add.isPending || update.isPending || remove.isPending
  const close = () => onOpenChange(false)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    const result = milestoneInputSchema.safeParse({ title, dueDate: dueDate === '' ? null : dueDate })
    if (!result.success) {
      const next: Partial<Record<string, string>> = {}
      for (const issue of result.error.issues) next[issue.path.map(String).join('.') || 'form'] ??= issue.message
      setClientErrors(next)
      return
    }
    setClientErrors({})
    if (milestone) update.mutate(result.data, { onSuccess: close })
    else add.mutate(result.data, { onSuccess: close })
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle>{milestone ? 'Edytuj kamień milowy' : 'Nowy kamień milowy'}</SheetTitle>
        <SheetDescription className="sr-only">Formularz kamienia milowego: nazwa i termin.</SheetDescription>
      </SheetHeader>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormField
          label="Nazwa"
          value={title}
          maxLength={MILESTONE_TITLE_MAX}
          autoComplete="off"
          onChange={(e) => {
            setTitle(e.target.value)
            setClientErrors({})
          }}
          error={errors['title']}
        />
        <FormField
          label="Termin"
          type="date"
          value={dueDate}
          onChange={(e) => {
            setDueDate(e.target.value)
            setClientErrors({})
          }}
          error={errors['dueDate']}
          clearLabel="Wyczyść termin"
          onClear={() => {
            setDueDate('')
            setClientErrors({})
          }}
        />
        {errors['form'] ? (
          <p role="alert" className="text-sm text-destructive">
            {errors['form']}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" loading={add.isPending || update.isPending} loadingText="Zapisywanie…">
          {milestone ? 'Zapisz zmiany' : 'Dodaj kamień milowy'}
        </Button>
        {milestone ? (
          <Button
            variant="outline"
            className="w-full text-destructive"
            disabled={pending}
            loading={remove.isPending}
            loadingText="Usuwanie…"
            onClick={() => remove.mutate(milestone.id, { onSuccess: close })}
          >
            Usuń kamień milowy
          </Button>
        ) : null}
      </form>
    </>
  )
}
