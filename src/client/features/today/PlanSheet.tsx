import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Checkbox } from '@/client/components/atoms/Checkbox'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { DayChips } from '@/client/components/molecules/DayChips'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/client/components/organisms/Sheet'
import { isApiError } from '@/client/lib/api'
import { addDays, capitalizeFirst, formatDayLongPl, todayInWarsaw } from '@/client/lib/date'
import { PLAN_MAX_DAYS_AHEAD, PLAN_SIZE } from '@/shared/goals'
import type { TodayResponse } from '@/shared/schemas/today'
import { candidateKey, planCandidates, toPlanInput, type PlanCandidate } from './planCandidates'
import { useSavePlan } from './planHooks'
import { planCandidatesQueryOptions, todayQueryOptions } from './queries'

type DayData = Pick<TodayResponse, 'date' | 'tasks' | 'goals' | 'plan'>

export interface PlanSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Dzień wybrany na starcie (domyślnie dziś). */
  initialDate?: string
}

export function PlanSheet({ open, onOpenChange, initialDate }: PlanSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>{open ? <PlanSheetBody initialDate={initialDate} onClose={() => onOpenChange(false)} /> : null}</SheetContent>
    </Sheet>
  )
}

function PlanSheetBody({ initialDate, onClose }: { initialDate: string | undefined; onClose: () => void }) {
  const todayQuery = useQuery(todayQueryOptions)
  const today = todayQuery.data?.date ?? todayInWarsaw()
  const [date, setDate] = useState(initialDate ?? today)
  const isToday = date === today
  const candidatesQuery = useQuery({ ...planCandidatesQueryOptions(date), enabled: !isToday })
  const query = isToday ? todayQuery : candidatesQuery
  const data: DayData | undefined = isToday ? todayQuery.data : candidatesQuery.data

  return (
    <>
      <SheetHeader>
        <SheetTitle>Zaplanuj dzień</SheetTitle>
        <SheetDescription>
          {capitalizeFirst(formatDayLongPl(date))}. Wybierz do {PLAN_SIZE} najważniejszych rzeczy.
        </SheetDescription>
      </SheetHeader>
      <DayChips
        label="Dzień planu"
        value={date}
        onChange={setDate}
        options={[
          { value: today, label: 'Dziś' },
          { value: addDays(today, 1), label: 'Jutro' },
        ]}
        min={today}
        max={addDays(today, PLAN_MAX_DAYS_AHEAD)}
      />
      {data ? (
        <PlanDayPicker key={date} date={date} data={data} onClose={onClose} />
      ) : query.isError ? (
        <ErrorState
          message={isApiError(query.error) && query.error.isNetwork ? 'Brak połączenia z internetem.' : 'Nie udało się wczytać zadań tego dnia.'}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : (
        <div aria-busy="true" aria-label="Wczytywanie zadań" className="flex flex-col gap-2">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      )}
    </>
  )
}

function PlanDayPicker({ date, data, onClose }: { date: string; data: DayData; onClose: () => void }) {
  const save = useSavePlan()
  const candidates = planCandidates(data)
  const [selected, setSelected] = useState<string[]>(() => data.plan.items.map((i) => candidateKey(i.kind, i.id)))
  const full = selected.length >= PLAN_SIZE
  const empty = candidates.tasks.length === 0 && candidates.goals.length === 0
  const toggle = (key: string, checked: boolean) =>
    setSelected((s) => (checked ? (s.includes(key) ? s : [...s, key]) : s.filter((k) => k !== key)))
  const error = isApiError(save.error)
    ? save.error.isNetwork
      ? 'Brak połączenia z internetem. Spróbuj ponownie.'
      : save.error.message
    : null

  const group = (label: string, items: PlanCandidate[]) =>
    items.length === 0 ? null : (
      <fieldset className="flex min-w-0 flex-col">
        <legend className="mb-1 text-sm font-medium">{label}</legend>
        <ul className="flex flex-col rounded-ctl border border-line">
          {items.map((c) => {
            const checked = selected.includes(c.key)
            return (
              <li key={c.key} className="border-b border-line last:border-b-0">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3">
                  <Checkbox
                    className="size-5"
                    checked={checked}
                    disabled={!checked && full}
                    onCheckedChange={(v) => toggle(c.key, v === true)}
                  />
                  <span className="min-w-0 flex-1 py-2 text-[15px] break-words">{c.title}</span>
                </label>
              </li>
            )
          })}
        </ul>
      </fieldset>
    )

  return (
    <>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        Wybrano {selected.length} z {PLAN_SIZE}.
      </p>
      {empty ? (
        <p className="text-[15px] text-muted-foreground">Dodaj zadania na ten dzień albo cele dnia, żeby wybrać Top 3.</p>
      ) : (
        <>
          {group('Zadania', candidates.tasks)}
          {group('Cele dnia', candidates.goals)}
        </>
      )}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button
        size="lg"
        className="w-full"
        loading={save.isPending}
        loadingText="Zapisywanie…"
        onClick={() => save.mutate({ date, input: toPlanInput(selected) }, { onSuccess: onClose })}
      >
        Zapisz Top 3
      </Button>
    </>
  )
}
