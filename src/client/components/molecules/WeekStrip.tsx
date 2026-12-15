import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { addDays, capitalizeFirst, formatDayLongPl, startOfWeek } from '@/client/lib/date'
import { cn } from '@/client/lib/utils'

const WEEKDAYS = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'] as const

/** Np. „14–20 grudnia” albo „29 listopada – 5 grudnia”. */
function rangeLabel(start: string): string {
  const end = addDays(start, 6)
  const month = (day: string) => formatDayLongPl(day).split(' ').pop() ?? ''
  const [d1, d2] = [Number(start.slice(8)), Number(end.slice(8))]
  return month(start) === month(end) ? `${d1}–${d2} ${month(end)}` : `${d1} ${month(start)} – ${d2} ${month(end)}`
}

export interface WeekStripProps {
  /** Wybrany dzień `YYYY-MM-DD`; pokazywany jest tydzień (pn–nd), w którym leży. */
  value: string
  /** Dziś (oznaczone w pasku). */
  today: string
  /** Dozwolony zakres dni (włącznie). */
  min: string
  max: string
  onChange: (day: string) => void
}

/** Pasek tygodnia z wyborem dnia i strzałkami do poprzedniego / następnego tygodnia (ten sam dzień tygodnia). */
export function WeekStrip({ value, today, min, max, onChange }: WeekStripProps) {
  const start = startOfWeek(value)
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const clamp = (day: string) => (day < min ? min : day > max ? max : day)
  const prevDisabled = addDays(start, -1) < min
  const nextDisabled = addDays(start, 7) > max
  return (
    <nav aria-label="Wybór dnia" className="mb-4 flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Poprzedni tydzień"
          disabled={prevDisabled}
          onClick={() => onChange(clamp(addDays(value, -7)))}
        >
          <Icon icon={ChevronLeft} size={20} />
        </Button>
        <p className="text-sm font-medium text-muted-foreground">{rangeLabel(start)}</p>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Następny tydzień"
          disabled={nextDisabled}
          onClick={() => onChange(clamp(addDays(value, 7)))}
        >
          <Icon icon={ChevronRight} size={20} />
        </Button>
      </div>
      <ul className="grid grid-cols-7 gap-1">
        {days.map((day, i) => {
          const selected = day === value
          const disabled = day < min || day > max
          return (
            <li key={day}>
              <button
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                aria-current={day === today ? 'date' : undefined}
                aria-label={capitalizeFirst(formatDayLongPl(day))}
                onClick={() => onChange(day)}
                className={cn(
                  'flex min-h-14 w-full flex-col items-center justify-center rounded-ctl border text-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-40',
                  selected
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-transparent text-muted-foreground hover:bg-muted',
                  !selected && day === today && 'border-primary text-foreground',
                )}
              >
                <span aria-hidden="true">{WEEKDAYS[i]}</span>
                <span aria-hidden="true" className="text-base font-semibold tabular-nums">
                  {Number(day.slice(8))}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
