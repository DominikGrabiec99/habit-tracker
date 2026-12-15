import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/client/components/atoms/Button'
import { DayChips } from '@/client/components/molecules/DayChips'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/client/components/organisms/Sheet'
import { isApiError } from '@/client/lib/api'
import { addDays, todayInWarsaw } from '@/client/lib/date'
import { PLAN_MAX_DAYS_AHEAD } from '@/shared/goals'
import { formatTasks, formatTaskDate } from './format'
import { useCopyDay } from './hooks'

export interface CopyDaySheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Dzień źródłowy `YYYY-MM-DD`. */
  from: string
  /** Liczba zadań do skopiowania (bez powtarzalnych) — z widoku, z którego otwarto arkusz. */
  count: number
}

export function CopyDaySheet({ open, onOpenChange, from, count }: CopyDaySheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>{open ? <CopyDayBody from={from} count={count} onClose={() => onOpenChange(false)} /> : null}</SheetContent>
    </Sheet>
  )
}

function CopyDayBody({ from, count, onClose }: { from: string; count: number; onClose: () => void }) {
  const today = todayInWarsaw()
  const tomorrow = addDays(today, 1)
  const [to, setTo] = useState(tomorrow === from ? addDays(from, 1) : tomorrow)
  const copy = useCopyDay()
  const navigate = useNavigate()
  const same = to === from
  const error = copy.isError
    ? isApiError(copy.error)
      ? copy.error.isNetwork
        ? 'Brak połączenia z internetem. Spróbuj ponownie.'
        : copy.error.message
      : 'Nie udało się skopiować zadań. Spróbuj ponownie.'
    : null

  const submit = () =>
    copy.mutate(
      { from, to },
      {
        onSuccess: ({ copied, skipped }) => {
          const where = to === tomorrow ? 'jutro' : formatTaskDate(to)
          const skippedNote = skipped > 0 ? ` (pominięto ${skipped})` : ''
          toast.success(copied === 0 ? `Nic nie skopiowano${skippedNote}` : `Skopiowano ${formatTasks(copied)} na ${where}${skippedNote}`, {
            action: { label: 'Pokaż', onClick: () => void navigate({ to: '/calendar', search: { view: 'day', date: to } }) },
          })
          onClose()
        },
      },
    )

  return (
    <>
      <SheetHeader>
        <SheetTitle>Skopiuj dzień</SheetTitle>
        <SheetDescription>Skopiowane zadania zostaną dodane do wybranego dnia jako nowe, niezrobione.</SheetDescription>
      </SheetHeader>
      <DayChips
        label="Dzień docelowy"
        value={to}
        onChange={(day) => {
          copy.reset()
          setTo(day)
        }}
        options={[
          { value: tomorrow, label: 'Jutro', disabled: tomorrow === from },
          { value: addDays(today, 2), label: 'Pojutrze', disabled: addDays(today, 2) === from },
        ]}
        min={today}
        max={addDays(today, PLAN_MAX_DAYS_AHEAD)}
        dateLabel="Inny dzień"
      />
      <p className="text-[15px]" aria-live="polite">
        {count > 0 ? `Skopiujesz ${formatTasks(count)}.` : 'Brak zadań do skopiowania.'}{' '}
        <span className="text-muted-foreground">Zadania powtarzalne i już istniejące na tym dniu zostaną pominięte; kopiowany jest też Top 3.</span>
      </p>
      {same ? (
        <p role="alert" className="text-sm text-destructive">
          Wybierz inny dzień niż źródłowy.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button size="lg" className="w-full" disabled={same || count === 0} loading={copy.isPending} loadingText="Kopiowanie…" onClick={submit}>
        {copy.isError ? 'Spróbuj ponownie' : 'Skopiuj'}
      </Button>
    </>
  )
}
