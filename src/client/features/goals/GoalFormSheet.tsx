import { useQuery } from '@tanstack/react-query'
import { Check, Circle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/client/components/organisms/Sheet'
import { habitsListQueryOptions } from '@/client/features/habits/queries'
import { isApiError } from '@/client/lib/api'
import type { GoalDto, GoalInput, GoalPeriod } from '@/shared/schemas/goals'
import { DeleteGoalDialog } from './DeleteGoalDialog'
import { GoalForm } from './GoalForm'
import { emptyGoalFormValues, valuesFromGoal, type GoalFormErrors } from './goalForm'
import { useCreateGoal, useDeleteGoal, useUpdateGoal } from './hooks'
import { goalDetailQueryOptions, goalsQueryOptions } from './queries'

export interface GoalFormSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Brak = tworzenie nowego celu w okresie `period` (dzień odniesienia: `anchorDay`). */
  goal?: GoalDto
  period: GoalPeriod
  anchorDay: string
}

function errorsFrom(error: unknown): GoalFormErrors {
  if (!isApiError(error)) return {}
  if (error.isNetwork) return { form: 'Brak połączenia z internetem. Spróbuj ponownie.' }
  return { [error.field ?? 'form']: error.message }
}

export function GoalFormSheet({ open, onOpenChange, goal, period, anchorDay }: GoalFormSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent aria-describedby={undefined}>
        {open ? <GoalFormSheetBody goal={goal} period={period} anchorDay={anchorDay} onOpenChange={onOpenChange} /> : null}
      </SheetContent>
    </Sheet>
  )
}

function GoalFormSheetBody({ goal, period, anchorDay, onOpenChange }: Omit<GoalFormSheetProps, 'open'>) {
  const editing = goal !== undefined
  const create = useCreateGoal()
  const update = useUpdateGoal()
  const remove = useDeleteGoal()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const initialValues = useMemo(() => (goal ? valuesFromGoal(goal) : emptyGoalFormValues(period, anchorDay)), [goal, period, anchorDay])
  // Okres/start aktualnie wybrany w formularzu — z niego pobieramy cele nadrzędne.
  const [target, setTarget] = useState({ period: initialValues.period, start: initialValues.periodStart })
  const parentsQuery = useQuery(goalsQueryOptions(target.period, target.start))
  const habits = useQuery(habitsListQueryOptions)
  const detail = useQuery({ ...goalDetailQueryOptions(goal?.id ?? 0), enabled: editing && goal.source === 'tasks' })
  const close = () => onOpenChange(false)
  const pending = create.isPending || update.isPending || remove.isPending

  const submit = (input: GoalInput) => {
    if (goal) update.mutate({ id: goal.id, input }, { onSuccess: close })
    else create.mutate(input, { onSuccess: close })
  }

  const parents = (parentsQuery.data?.parents ?? []).filter((p) => p.id !== goal?.id).map((p) => ({ id: p.id, title: p.title }))
  const tasks = detail.data?.tasks ?? []

  return (
    <>
      <SheetHeader>
        <SheetTitle>{editing ? 'Edytuj cel' : 'Nowy cel'}</SheetTitle>
        <SheetDescription className="sr-only">Formularz celu: okres, tytuł, cel liczbowy, źródło postępu i cel nadrzędny.</SheetDescription>
      </SheetHeader>
      <GoalForm
        key={goal?.id ?? 'new'}
        initialValues={initialValues}
        anchorDay={anchorDay}
        editing={editing}
        parents={parents}
        habits={(habits.data?.active ?? []).map((h) => ({ id: h.id, name: h.name }))}
        pending={create.isPending || update.isPending}
        serverErrors={errorsFrom(create.error ?? update.error)}
        submitLabel={editing ? 'Zapisz zmiany' : 'Dodaj cel'}
        onSubmit={submit}
        onPeriodChange={(p, start) => setTarget({ period: p, start })}
        tasksSlot={
          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-medium">Podpięte zadania</p>
            {editing && tasks.length > 0 ? (
              <ul aria-label="Podpięte zadania" className="flex flex-col rounded-ctl border border-line">
                {tasks.map((t) => (
                  <li key={t.id} className="flex min-h-11 items-center gap-2 border-b border-line px-3 text-[15px] last:border-b-0">
                    <Icon icon={t.status === 'done' ? Check : Circle} size={16} label={t.status === 'done' ? 'Zrobione' : 'Do zrobienia'} />
                    <span className={t.status === 'done' ? 'text-muted-foreground line-through' : undefined}>{t.title}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Zadanie podepniesz do celu w jego formularzu (pole „Cel”).</p>
            )}
          </div>
        }
        actionsSlot={
          goal ? (
            <>
              <Button variant="outline" className="w-full text-destructive" disabled={pending} onClick={() => setConfirmDelete(true)}>
                Usuń
              </Button>
              <DeleteGoalDialog
                open={confirmDelete}
                onOpenChange={setConfirmDelete}
                pending={remove.isPending}
                hasChildren={goal.childCount > 0}
                onConfirm={() =>
                  remove.mutate(goal.id, {
                    onSuccess: () => {
                      setConfirmDelete(false)
                      close()
                    },
                    onError: () => setConfirmDelete(false),
                  })
                }
              />
            </>
          ) : null
        }
      />
    </>
  )
}
