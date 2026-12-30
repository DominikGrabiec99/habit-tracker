import { useState, type FormEvent } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Checkbox } from '@/client/components/atoms/Checkbox'
import { Input } from '@/client/components/atoms/Input'
import { Label } from '@/client/components/atoms/Label'
import { ToggleGroup, ToggleGroupItem } from '@/client/components/atoms/ToggleGroup'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/client/components/organisms/Sheet'
import { isApiError } from '@/client/lib/api'
import { addDays, todayInWarsaw } from '@/client/lib/date'
import { PLAN_MAX_DAYS_AHEAD } from '@/shared/goals'
import { taskInputSchema } from '@/shared/schemas/tasks'
import { BacklogPicker } from './BacklogPicker'
import { formatTaskMeta } from './format'
import { useCreateTask } from './hooks'

type When = 'today' | 'tomorrow' | 'none'

export interface TaskDraft {
  title: string
  date: string | null
  startTime: string | null
  priority: 'normal' | 'high'
}

export interface QuickAddSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Przejście do pełnego formularza z wpisanym tytułem. */
  onMoreOptions: (draft: TaskDraft) => void
  /** Stały termin (np. z kalendarza): zastępuje wybór Dziś / Jutro / Bez daty. */
  initial?: { date: string; startTime: string | null } | undefined
  /** Kontekst dnia: pod formularzem pojawia się lista zadań bez daty do zaplanowania. */
  backlogDate?: string | undefined
}

export function QuickAddSheet({ open, onOpenChange, onMoreOptions, initial, backlogDate }: QuickAddSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        {open ? (
          <QuickAddBody onOpenChange={onOpenChange} onMoreOptions={onMoreOptions} initial={initial} backlogDate={backlogDate} />
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

function dateFor(when: When): string | null {
  const today = todayInWarsaw()
  return when === 'today' ? today : when === 'tomorrow' ? addDays(today, 1) : null
}

/** Dzień dla listy bez daty: termin z kontekstu albo z przełącznika („Bez daty” = dzień kontekstu); tylko dziś … +30. */
function backlogTarget(backlogDate: string | undefined, initialDate: string | undefined, when: When): string | null {
  if (backlogDate === undefined) return null
  const target = initialDate ?? dateFor(when) ?? backlogDate
  const today = todayInWarsaw()
  return target >= today && target <= addDays(today, PLAN_MAX_DAYS_AHEAD) ? target : null
}

function QuickAddBody({
  onOpenChange,
  onMoreOptions,
  initial,
  backlogDate,
}: Pick<QuickAddSheetProps, 'onOpenChange' | 'onMoreOptions' | 'initial' | 'backlogDate'>) {
  const create = useCreateTask()
  const [title, setTitle] = useState('')
  const [when, setWhen] = useState<When>('today')
  const [urgent, setUrgent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const serverError = create.error
    ? isApiError(create.error) && create.error.isNetwork
      ? 'Brak połączenia z internetem. Spróbuj ponownie.'
      : isApiError(create.error)
        ? create.error.message
        : 'Nie udało się dodać zadania.'
    : null
  const shownError = error ?? serverError
  const target = backlogTarget(backlogDate, initial?.date, when)

  const draft = (): TaskDraft => ({
    title,
    date: initial ? initial.date : dateFor(when),
    startTime: initial ? initial.startTime : null,
    priority: urgent ? 'high' : 'normal',
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (create.isPending) return
    const d = draft()
    const result = taskInputSchema.safeParse(d)
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Nieprawidłowe dane.')
      return
    }
    setError(null)
    create.mutate(result.data, { onSuccess: () => onOpenChange(false) })
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle>Nowe zadanie</SheetTitle>
        <SheetDescription className="sr-only">Szybkie dodawanie zadania: tytuł, termin i priorytet.</SheetDescription>
      </SheetHeader>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="quick-task-title">Tytuł</Label>
          <Input
            id="quick-task-title"
            autoFocus
            autoComplete="off"
            maxLength={200}
            value={title}
            aria-invalid={shownError ? true : undefined}
            aria-describedby={shownError ? 'quick-task-error' : undefined}
            onChange={(e) => {
              setTitle(e.target.value)
              setError(null)
              create.reset()
            }}
          />
          {shownError ? (
            <p id="quick-task-error" role="alert" className="text-sm text-destructive">
              {shownError}
            </p>
          ) : null}
        </div>
        {initial ? (
          <p className="text-[15px]">
            <span className="text-muted-foreground">Termin: </span>
            <span className="font-semibold">{formatTaskMeta(initial.date, initial.startTime)}</span>
          </p>
        ) : (
          <ToggleGroup type="single" value={when} aria-label="Termin" onValueChange={(v) => v && setWhen(v as When)}>
            <ToggleGroupItem value="today">Dziś</ToggleGroupItem>
            <ToggleGroupItem value="tomorrow">Jutro</ToggleGroupItem>
            <ToggleGroupItem value="none">Bez daty</ToggleGroupItem>
          </ToggleGroup>
        )}
        <div className="flex items-center gap-3">
          <Checkbox id="quick-task-urgent" checked={urgent} onCheckedChange={(c) => setUrgent(c === true)} />
          <Label htmlFor="quick-task-urgent">Pilne</Label>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={create.isPending} loadingText="Dodawanie…">
          Dodaj
        </Button>
        <Button variant="ghost" disabled={create.isPending} onClick={() => onMoreOptions(draft())}>
          Więcej opcji
        </Button>
      </form>
      {target ? <BacklogPicker date={target} keepOpen={title.trim() !== ''} onClose={() => onOpenChange(false)} /> : null}
    </>
  )
}
