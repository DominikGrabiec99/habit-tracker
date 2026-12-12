import { useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Checkbox } from '@/client/components/atoms/Checkbox'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/client/components/organisms/Sheet'
import { isApiError } from '@/client/lib/api'
import { PLAN_SIZE } from '@/shared/goals'
import type { TodayResponse } from '@/shared/schemas/today'
import { candidateKey, planCandidates, toPlanInput, type PlanCandidate } from './planCandidates'
import { useSavePlan } from './planHooks'

export interface PlanSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  today: Pick<TodayResponse, 'date' | 'tasks' | 'goals' | 'plan'>
}

export function PlanSheet({ open, onOpenChange, today }: PlanSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>{open ? <PlanSheetBody today={today} onClose={() => onOpenChange(false)} /> : null}</SheetContent>
    </Sheet>
  )
}

function PlanSheetBody({ today, onClose }: { today: PlanSheetProps['today']; onClose: () => void }) {
  const save = useSavePlan()
  const candidates = planCandidates(today)
  const [selected, setSelected] = useState<string[]>(() => today.plan.items.map((i) => candidateKey(i.kind, i.id)))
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
      <SheetHeader>
        <SheetTitle>Zaplanuj dzień</SheetTitle>
        <SheetDescription>
          Wybierz do {PLAN_SIZE} najważniejszych rzeczy. Wybrano {selected.length} z {PLAN_SIZE}.
        </SheetDescription>
      </SheetHeader>
      {empty ? (
        <p className="text-[15px] text-muted-foreground">Dodaj zadania na dziś albo cele dnia, żeby wybrać Top 3.</p>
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
        onClick={() => save.mutate({ date: today.date, input: toPlanInput(selected) }, { onSuccess: onClose })}
      >
        Zapisz Top 3
      </Button>
    </>
  )
}
