import { Pencil, Snowflake, SkipForward, Trash2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { Input } from '@/client/components/atoms/Input'
import { Label } from '@/client/components/atoms/Label'
import { Stepper } from '@/client/components/molecules/Stepper'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/client/components/organisms/Sheet'
import { formatNumber } from '@/client/lib/format'
import { useHabitLogMutation } from '@/client/features/habits/hooks'
import { round3 } from '@/shared/habits'
import { quickAmounts } from './quickAmounts'
import type { TodayHabit } from '@/shared/schemas/today'

export interface HabitLogSheetProps {
  habit: TodayHabit | null
  date: string
  /** Dzień w przyszłości: bez zmiany wpisu (tylko edycja i usuwanie nawyku). */
  readOnly?: boolean
  /** Dzień inny niż dziś — teksty bez „dziś”. */
  otherDay?: boolean
  onClose: () => void
  /** Otwiera edycję nawyku (arkusz zamyka się sam). */
  onEdit: (habit: TodayHabit) => void
  /** Prosi o potwierdzenie usunięcia nawyku (arkusz zamyka się sam). */
  onDelete: (habit: TodayHabit) => void
}

export function HabitLogSheet({ habit, date, readOnly, otherDay, onClose, onEdit, onDelete }: HabitLogSheetProps) {
  return (
    <Sheet open={habit !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent>
        {habit ? (
          <HabitLogSheetBody
            key={habit.id}
            habit={habit}
            date={date}
            readOnly={readOnly}
            otherDay={otherDay}
            onClose={onClose}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

function HabitLogSheetBody({
  habit,
  date,
  readOnly,
  otherDay,
  onClose,
  onEdit,
  onDelete,
}: Omit<HabitLogSheetProps, 'habit'> & { habit: TodayHabit }) {
  const mutation = useHabitLogMutation(habit.id)
  const quantity = habit.type === 'quantity' && habit.target !== null
  const step = habit.step ?? 1
  const initial = habit.log && (habit.log.status === 'done' || habit.log.status === 'partial') ? habit.log.value : 0
  const [draft, setDraft] = useState(String(initial).replace('.', ','))
  const parsed = Number(draft.trim().replace(',', '.'))
  const valid = draft.trim() !== '' && Number.isFinite(parsed) && parsed >= 0
  const current = valid ? parsed : 0

  const run = (action: Parameters<typeof mutation.mutate>[0]['action']) => {
    mutation.mutate({ date, action })
    onClose()
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle>{habit.name}</SheetTitle>
        <SheetDescription className="sr-only">
          {readOnly ? 'Opcje nawyku.' : otherDay ? 'Opcje wpisu tego dnia.' : 'Opcje wpisu na dziś.'}
        </SheetDescription>
      </SheetHeader>
      {quantity && !readOnly ? (
        <div className="flex flex-col gap-3">
          <Stepper
            value={`${formatNumber(current)} ${habit.unit ?? ''}`.trim()}
            decrementLabel={`Zmniejsz o ${formatNumber(step)}`}
            incrementLabel={`Zwiększ o ${formatNumber(step)}`}
            decrementDisabled={current <= 0}
            onDecrement={() => setDraft(String(Math.max(0, round3(current - step))).replace('.', ','))}
            onIncrement={() => setDraft(String(round3(current + step)).replace('.', ','))}
          />
          <div role="group" aria-label="Szybkie kwoty" className="flex flex-wrap gap-2">
            {quickAmounts(current, step, habit.target ?? 0, habit.unit ?? '').map((chip) => (
              <Button key={chip.key} variant="outline" onClick={() => run({ type: 'set', value: chip.value })}>
                {chip.label}
              </Button>
            ))}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="habit-log-value">Ustaw wartość</Label>
            <div className="flex gap-2">
              <Input
                id="habit-log-value"
                inputMode="decimal"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                aria-invalid={!valid || undefined}
              />
              <Button size="lg" disabled={!valid} onClick={() => run({ type: 'set', value: current })}>
                Zapisz
              </Button>
            </div>
            {!valid ? (
              <p role="alert" className="text-sm text-destructive">
                Podaj liczbę nie mniejszą niż 0.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
      {readOnly ? null : (
        <div className="flex flex-col gap-2">
          <Button variant="outline" onClick={() => run({ type: 'status', status: 'freeze' })}>
            <Icon icon={Snowflake} size={18} />
            Oznacz jako dzień wolny
          </Button>
          <Button variant="outline" onClick={() => run({ type: 'status', status: 'skipped' })}>
            <Icon icon={SkipForward} size={18} />
            {otherDay ? 'Pomiń ten dzień' : 'Pomiń dziś'}
          </Button>
          <Button variant="ghost" onClick={() => run({ type: 'clear' })}>
            <Icon icon={Undo2} size={18} />
            {otherDay ? 'Wyczyść wpis tego dnia' : 'Wyczyść dzisiejszy wpis'}
          </Button>
        </div>
      )}
      <div role="group" aria-label="Zarządzaj nawykiem" className="flex flex-col gap-2 border-t border-line pt-4">
        <Button
          variant="outline"
          onClick={() => {
            onClose()
            onEdit(habit)
          }}
        >
          <Icon icon={Pencil} size={18} />
          Edytuj nawyk
        </Button>
        <Button
          variant="ghost"
          className="text-destructive hover:text-destructive"
          onClick={() => {
            onClose()
            onDelete(habit)
          }}
        >
          <Icon icon={Trash2} size={18} />
          Usuń nawyk
        </Button>
      </div>
    </>
  )
}
