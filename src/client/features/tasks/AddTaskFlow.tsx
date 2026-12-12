import { useState } from 'react'
import { QuickAddSheet, type TaskDraft } from './QuickAddSheet'
import { TaskSheet } from './TaskSheet'

/** Szybkie dodawanie z możliwością przejścia do pełnego formularza („Więcej opcji”). */
export function AddTaskFlow({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [full, setFull] = useState<TaskDraft | null>(null)
  return (
    <>
      <QuickAddSheet
        open={open}
        onOpenChange={onOpenChange}
        onMoreOptions={(draft) => {
          setFull(draft)
          onOpenChange(false)
        }}
      />
      <TaskSheet
        open={full !== null}
        onOpenChange={(next) => !next && setFull(null)}
        draft={full ? { title: full.title, date: full.date ?? '', priority: full.priority } : undefined}
      />
    </>
  )
}
