import { useState } from 'react'
import { QuickAddSheet, type TaskDraft } from './QuickAddSheet'
import { TaskSheet } from './TaskSheet'

/** Szybkie dodawanie z możliwością przejścia do pełnego formularza („Więcej opcji”). */
export function AddTaskFlow({
  open,
  onOpenChange,
  initial,
  backlogDate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Wstępnie ustawiony termin (data i opcjonalnie godzina), np. z kliknięcia w siatkę kalendarza. */
  initial?: { date: string; startTime: string | null } | undefined
  /** Kontekst dnia (Dziś, widok dnia) — arkusz pokazuje wtedy zadania bez daty do wybrania. */
  backlogDate?: string | undefined
}) {
  const [full, setFull] = useState<TaskDraft | null>(null)
  return (
    <>
      <QuickAddSheet
        open={open}
        onOpenChange={onOpenChange}
        initial={initial}
        backlogDate={backlogDate}
        onMoreOptions={(draft) => {
          setFull(draft)
          onOpenChange(false)
        }}
      />
      <TaskSheet
        open={full !== null}
        onOpenChange={(next) => !next && setFull(null)}
        draft={full ? { title: full.title, date: full.date ?? '', startTime: full.startTime ?? '', priority: full.priority } : undefined}
      />
    </>
  )
}
