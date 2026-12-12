import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import type { GoalPeriod } from '@/shared/schemas/goals'
import { formatPeriodTitle, PERIOD_NAV_LABEL } from './format'

export interface PeriodNavProps {
  period: GoalPeriod
  start: string
  onShift: (delta: -1 | 1) => void
  onToday?: () => void
  prevDisabled?: boolean
  nextDisabled?: boolean
}

/** Nawigacja okresu: ← nagłówek → (+ „Dziś”, gdy to nie bieżący okres). */
export function PeriodNav({ period, start, onShift, onToday, prevDisabled, nextDisabled }: PeriodNavProps) {
  const labels = PERIOD_NAV_LABEL[period]
  return (
    <div className="flex items-center justify-between gap-2">
      <Button variant="outline" size="icon" aria-label={labels.prev} disabled={prevDisabled} onClick={() => onShift(-1)}>
        <Icon icon={ChevronLeft} size={20} />
      </Button>
      <div className="flex min-w-0 flex-1 flex-col items-center">
        <h2 aria-live="polite" className="text-center font-display text-base font-semibold">
          {formatPeriodTitle(period, start)}
        </h2>
        {onToday ? (
          <Button variant="link" className="min-h-11" onClick={onToday}>
            Wróć do bieżącego
          </Button>
        ) : null}
      </div>
      <Button variant="outline" size="icon" aria-label={labels.next} disabled={nextDisabled} onClick={() => onShift(1)}>
        <Icon icon={ChevronRight} size={20} />
      </Button>
    </div>
  )
}
