import { ArchiveRestore, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import type { HabitsListResponse } from '@/shared/schemas/habits'
import { HabitIconBadge } from './HabitIconBadge'
import { useRestoreHabit } from './hooks'

export function ArchivedHabits({ habits }: { habits: HabitsListResponse['archived'] }) {
  const [open, setOpen] = useState(false)
  const restore = useRestoreHabit()
  if (habits.length === 0) return null
  return (
    <section aria-label="Zarchiwizowane nawyki" className="flex flex-col gap-2">
      <Button variant="ghost" className="justify-between" aria-expanded={open} aria-controls="archived-habits" onClick={() => setOpen((v) => !v)}>
        Zarchiwizowane ({habits.length})
        <Icon icon={ChevronDown} size={18} className={open ? 'rotate-180' : undefined} />
      </Button>
      {open ? (
        <ul id="archived-habits" className="flex flex-col gap-2">
          {habits.map((habit) => (
            <li key={habit.id} className="flex items-center gap-3 rounded-card border border-line bg-card p-3">
              <HabitIconBadge icon={habit.icon} color={habit.color} size={36} className="opacity-60" />
              <span className="min-w-0 flex-1 truncate text-[15px] text-muted-foreground">{habit.name}</span>
              <Button
                variant="outline"
                aria-label={`Przywróć nawyk ${habit.name}`}
                loading={restore.isPending && restore.variables === habit.id}
                loadingText="Przywracanie…"
                onClick={() => restore.mutate(habit.id)}
              >
                <Icon icon={ArchiveRestore} size={18} />
                Przywróć
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
