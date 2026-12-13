import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/client/components/atoms/Button'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/client/components/organisms/Sheet'
import { isApiError } from '@/client/lib/api'
import type { TaskInput } from '@/shared/schemas/tasks'
import { DeleteTaskDialog } from './DeleteTaskDialog'
import { useCreateTask, useDeleteTask, useMoveTaskToTomorrow, useUpdateTask } from './hooks'
import { goalOptionsQueryOptions } from '@/client/features/goals/queries'
import { projectsListQueryOptions } from '@/client/features/projects/queries'
import { taskDetailQueryOptions, tagsQueryOptions } from './queries'
import { SubtaskList } from './SubtaskList'
import { emptyTaskFormValues, valuesFromTask, type TaskFormErrors, type TaskFormValues } from './taskFormModel'
import { TaskForm } from './TaskForm'

export interface TaskSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Brak = tworzenie nowego zadania. */
  taskId?: number
  /** Wartości startowe w trybie tworzenia (np. z szybkiego dodawania). */
  draft?: Partial<TaskFormValues>
}

const RETRY_FEEDBACK_MS = 800

function errorsFrom(error: unknown): TaskFormErrors {
  if (!isApiError(error)) return {}
  if (error.isNetwork) return { form: 'Brak połączenia z internetem. Spróbuj ponownie.' }
  return { [error.field ?? 'form']: error.message }
}

export function TaskSheet({ open, onOpenChange, taskId, draft }: TaskSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>{open ? <TaskSheetBody taskId={taskId} draft={draft} onOpenChange={onOpenChange} /> : null}</SheetContent>
    </Sheet>
  )
}

function TaskSheetBody({ taskId, draft, onOpenChange }: Pick<TaskSheetProps, 'taskId' | 'draft' | 'onOpenChange'>) {
  const editing = taskId !== undefined
  const detail = useQuery({ ...taskDetailQueryOptions(taskId ?? 0), enabled: editing })
  const tags = useQuery(tagsQueryOptions)
  const goalOptions = useQuery(goalOptionsQueryOptions)
  const projectsQuery = useQuery(projectsListQueryOptions)
  const create = useCreateTask()
  const update = useUpdateTask()
  const remove = useDeleteTask()
  const move = useMoveTaskToTomorrow()
  const [confirmDelete, setConfirmDelete] = useState(false)
  // Offline `refetch()` czeka na sieć (zapytanie jest wstrzymane), więc `isFetching` nie pokazuje żadnej reakcji —
  // po kliknięciu „Spróbuj ponownie” pokazujemy „Ponawianie…” przez chwilę.
  const [retrying, setRetrying] = useState(false)
  const retry = () => {
    setRetrying(true)
    void detail.refetch()
    window.setTimeout(() => setRetrying(false), RETRY_FEEDBACK_MS)
  }
  const task = detail.data?.task
  const notFound = detail.isError && isApiError(detail.error) && detail.error.status === 404

  useEffect(() => {
    if (notFound) {
      toast.error('Zadanie zostało usunięte')
      onOpenChange(false)
    }
  }, [notFound, onOpenChange])

  const initialValues = useMemo(() => (task ? valuesFromTask(task) : emptyTaskFormValues(draft)), [task, draft])
  const pending = create.isPending || update.isPending || remove.isPending || move.isPending
  const serverErrors = errorsFrom(create.error ?? update.error)
  const close = () => onOpenChange(false)

  const submit = (input: TaskInput) => {
    if (taskId !== undefined) update.mutate({ id: taskId, input }, { onSuccess: close })
    else create.mutate(input, { onSuccess: close })
  }

  let body
  // Formularz montujemy dopiero po świeżym pobraniu — cache z poprzedniego otwarcia mógłby cofnąć zmiany.
  const fresh = task !== undefined && detail.isFetchedAfterMount
  if (editing && !fresh) {
    body =
      detail.fetchStatus === 'paused' ? (
        <ErrorState message="Brak połączenia z internetem." onRetry={retry} retrying={retrying} />
      ) : detail.isError && !notFound && !detail.isFetching ? (
        <ErrorState
          message={isApiError(detail.error) && detail.error.isNetwork ? 'Brak połączenia z internetem.' : 'Nie udało się wczytać zadania.'}
          onRetry={retry}
          retrying={retrying || detail.isFetching}
        />
      ) : (
        <div role="status" aria-label="Wczytywanie zadania" className="flex flex-col gap-4">
          <Skeleton className="h-[52px] w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-[52px] w-full" />
          <Skeleton className="h-[52px] w-full" />
        </div>
      )
  } else {
    body = (
      <TaskForm
        key={taskId ?? 'new'}
        initialValues={initialValues}
        tags={tags.data?.tags ?? []}
        goals={goalOptions.data?.items ?? []}
        // Archiwalne projekty znikają z wyboru, chyba że zadanie już do nich należy.
        projects={(projectsQuery.data?.items ?? []).filter((p) => p.status !== 'archived' || String(p.id) === initialValues.projectId)}
        pending={create.isPending || update.isPending}
        serverErrors={serverErrors}
        submitLabel={editing ? 'Zapisz zmiany' : 'Dodaj zadanie'}
        onSubmit={submit}
        subtasksSlot={
          task ? (
            <SubtaskList parentId={task.id} subtasks={task.subtasks} />
          ) : (
            <p className="text-sm text-muted-foreground">Podzadania dodasz po zapisaniu.</p>
          )
        }
        actionsSlot={
          task ? (
            <>
              {task.status === 'todo' ? (
                <Button
                  variant="outline"
                  className="w-full"
                  disabled={pending}
                  loading={move.isPending}
                  loadingText="Przenoszenie…"
                  onClick={() => move.mutate(task.id, { onSuccess: close })}
                >
                  Na jutro
                </Button>
              ) : null}
              <Button variant="outline" className="w-full text-destructive" disabled={pending} onClick={() => setConfirmDelete(true)}>
                Usuń
              </Button>
              <DeleteTaskDialog
                open={confirmDelete}
                onOpenChange={setConfirmDelete}
                pending={remove.isPending}
                hasSubtasks={task.subtasks.length > 0}
                recurring={task.recurrence !== null}
                onConfirm={() =>
                  remove.mutate(task.id, {
                    onSuccess: () => {
                      setConfirmDelete(false)
                      close()
                    },
                    onError: () => {
                      setConfirmDelete(false)
                      toast.error('Nie udało się usunąć zadania.')
                    },
                  })
                }
              />
            </>
          ) : null
        }
      />
    )
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle>{editing ? 'Edytuj zadanie' : 'Nowe zadanie'}</SheetTitle>
        <SheetDescription className="sr-only">
          Formularz zadania: tytuł, notatki, termin, priorytet, tagi, powtarzanie i podzadania.
        </SheetDescription>
      </SheetHeader>
      {/* Tytuł z cache (poprzednie otwarcie) celowo nie jest pokazywany pod nagłówkiem — mógłby być nieaktualny. */}
      {body}
    </>
  )
}
