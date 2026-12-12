import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import type { StatsRange } from '@/shared/stats'
import { formatRangeTitle, RANGE_NAV_LABEL } from './format'

export interface RangeNavProps {
  range: StatsRange
  from: string
  onShift: (delta: -1 | 1) => void
  /** Następny okres jest w przyszłości — strzałka wyłączona. */
  nextDisabled: boolean
  onCurrent?: () => void
}

/** Nawigacja okresu statystyk: ← tytuł →. */
export function RangeNav({ range, from, onShift, nextDisabled, onCurrent }: RangeNavProps) {
  const labels = RANGE_NAV_LABEL[range]
  return (
    <div className="flex items-center justify-between gap-2">
      <Button variant="outline" size="icon" aria-label={labels.prev} onClick={() => onShift(-1)}>
        <Icon icon={ChevronLeft} size={20} />
      </Button>
      <div className="flex min-w-0 flex-1 flex-col items-center">
        <h2 aria-live="polite" className="text-center font-display text-base font-semibold">
          {formatRangeTitle(range, from)}
        </h2>
        {onCurrent ? (
          <Button variant="link" className="min-h-11" onClick={onCurrent}>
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
