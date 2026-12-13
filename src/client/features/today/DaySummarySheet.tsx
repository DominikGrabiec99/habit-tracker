import { useState, type FormEvent } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/client/components/organisms/Sheet'
import { JournalFields } from '@/client/features/journal/JournalFields'
import { validateJournal, valuesFromEntry, type JournalErrors, type JournalValues } from '@/client/features/journal/journalForm'
import { useSaveJournal } from '@/client/features/journal/hooks'
import { useMoveManyToTomorrow, useMoveTaskToTomorrow } from '@/client/features/tasks/hooks'
import { isApiError } from '@/client/lib/api'
import { capitalizeFirst, formatDayLongPl } from '@/client/lib/date'
import type { TaskDto } from '@/shared/schemas/tasks'
import type { TodayResponse } from '@/shared/schemas/today'
import { computeDayProgress, habitProgress, planProgress, type DayProgress } from './dayProgressModel'

export interface DaySummarySheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  today: TodayResponse
}

export function DaySummarySheet({ open, onOpenChange, today }: DaySummarySheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>{open ? <SummaryBody today={today} onClose={() => onOpenChange(false)} /> : null}</SheetContent>
    </Sheet>
  )
}

function Tile({ progress, label }: { progress: DayProgress; label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-0.5 rounded-card border border-line bg-card px-2 py-3 text-center">
      <p className="font-display text-xl font-bold tabular-nums">
        {progress.done} / {progress.total}
      </p>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  )
}

function SummaryBody({ today, onClose }: { today: TodayResponse; onClose: () => void }) {
  const save = useSaveJournal({ successMessage: 'Dzień zamknięty' })
  const moveAll = useMoveManyToTomorrow()
  const [values, setValues] = useState<JournalValues>(() => valuesFromEntry(today.journal))
  const [errors, setErrors] = useState<JournalErrors>({})
  const open = [...today.tasks.items, ...today.tasks.overdue].filter((t) => t.status === 'todo')
  const serverError = isApiError(save.error)
    ? save.error.isNetwork
      ? 'Brak połączenia z internetem. Spróbuj ponownie.'
      : save.error.message
    : undefined
  const formError = errors['form'] ?? serverError

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (save.isPending) return
    const result = validateJournal(values)
    if ('errors' in result) return setErrors(result.errors)
    setErrors({})
    save.mutate({ date: today.date, input: result.input }, { onSuccess: onClose })
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle>Podsumowanie dnia</SheetTitle>
        <SheetDescription>{capitalizeFirst(formatDayLongPl(today.date))}</SheetDescription>
      </SheetHeader>

      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Wyniki dnia">
        <Tile progress={computeDayProgress(today)} label="wszystko" />
        <Tile progress={planProgress(today.plan)} label="Top 3" />
        <Tile progress={habitProgress(today.habits)} label="nawyki" />
      </div>

      <section aria-labelledby="summary-open-title" className="flex flex-col gap-2">
        <h3 id="summary-open-title" className="text-sm font-medium">
          Niezrobione zadania
        </h3>
        {open.length > 0 ? (
          <>
            <ul aria-label="Niezrobione zadania" className="flex flex-col rounded-ctl border border-line">
              {open.map((task) => (
                <OpenTaskRow key={task.id} task={task} />
              ))}
            </ul>
            <Button
              variant="outline"
              className="w-full"
              loading={moveAll.isPending}
              loadingText="Przenoszenie…"
              onClick={() => moveAll.mutate('today_and_overdue')}
            >
              Wszystko na jutro
            </Button>
          </>
        ) : (
          <p className="text-[15px] text-muted-foreground">Wszystkie zadania zrobione albo przeniesione. Dobra robota!</p>
        )}
      </section>

      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <JournalFields
          idPrefix="summary"
          values={values}
          errors={{ ...errors, ...(serverError ? { form: serverError } : {}) }}
          onChange={(next) => {
            setValues((v) => ({ ...v, ...next }))
            setErrors({})
          }}
        />
        {formError ? (
          <p role="alert" className="text-sm text-destructive">
            {formError}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" loading={save.isPending} loadingText="Zapisywanie…">
          Zapisz i zamknij dzień
        </Button>
      </form>
    </>
  )
}

function OpenTaskRow({ task }: { task: TaskDto }) {
  const move = useMoveTaskToTomorrow()
  return (
    <li className="flex min-h-11 items-center gap-2 border-b border-line pl-3 last:border-b-0">
      <span className="min-w-0 flex-1 py-2 text-[15px] break-words">{task.title}</span>
      <Button
        variant="ghost"
        loading={move.isPending}
        loadingText="…"
        aria-label={`Przenieś na jutro: ${task.title}`}
        onClick={() => move.mutate(task.id)}
      >
        Jutro
      </Button>
    </li>
  )
}
