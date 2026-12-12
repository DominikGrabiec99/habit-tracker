import { useMemo } from 'react'
import { cn } from '@/client/lib/utils'
import { formatTasks } from '@/client/features/tasks/format'
import type { TaskDto } from '@/shared/schemas/tasks'
import { dayLabel, dayOfMonth, weekdayAbbr } from './format'
import { monthGrid } from './layout'

const MAX_DOTS = 3

/** Siatka miesiąca 6 × 7: numer dnia, do 3 kropek zadań i „+N”; dotknięcie dnia otwiera widok dnia. */
export function MonthGrid({ date, today, tasks, onSelectDay }: { date: string; today: string; tasks: TaskDto[]; onSelectDay: (day: string) => void }) {
  const cells = useMemo(() => monthGrid(date), [date])
  const byDay = useMemo(() => {
    const map = new Map<string, TaskDto[]>()
    for (const t of tasks) {
      if (!t.date) continue
      const list = map.get(t.date)
      if (list) list.push(t)
      else map.set(t.date, [t])
    }
    return map
  }, [tasks])
  return (
    <div data-testid="month-grid" className="overflow-hidden rounded-card border border-line bg-card">
      <div className="grid grid-cols-7 border-b border-line" aria-hidden="true">
        {cells.slice(0, 7).map((c) => (
          <span key={c.day} className="py-2 text-center text-[11px] font-medium uppercase text-muted-foreground">
            {weekdayAbbr(c.day)}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map(({ day, inMonth }) => {
          const list = byDay.get(day) ?? []
          const isToday = day === today
          return (
            <button
              key={day}
              type="button"
              data-day={day}
              aria-label={`${dayLabel(day)}${list.length > 0 ? `, ${formatTasks(list.length)}` : ', brak zadań'}${isToday ? ' (dzisiaj)' : ''}`}
              aria-current={isToday ? 'date' : undefined}
              onClick={() => onSelectDay(day)}
              className={cn(
                'flex min-h-[60px] flex-col items-center gap-1 border-b border-r border-line px-0.5 py-1.5 outline-none [&:nth-child(7n)]:border-r-0 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50',
                !inMonth && 'bg-muted/50',
              )}
            >
              <span
                className={cn(
                  'flex size-7 items-center justify-center rounded-full text-[14px] font-semibold',
                  isToday ? 'bg-primary text-primary-foreground' : inMonth ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {dayOfMonth(day)}
              </span>
              {list.length > 0 ? (
                <span aria-hidden="true" className="flex items-center gap-0.5">
                  {list.slice(0, MAX_DOTS).map((t) => (
                    <span key={t.id} className={cn('size-1.5 rounded-full', t.status === 'done' ? 'bg-dot-outline' : 'bg-primary')} />
                  ))}
                  {list.length > MAX_DOTS ? <span className="text-[10px] font-semibold leading-none text-muted-foreground">+{list.length - MAX_DOTS}</span> : null}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}
