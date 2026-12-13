import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'

export interface PeriodNavProps {
  title: string
  prevLabel: string
  nextLabel: string
  onShift: (delta: -1 | 1) => void
  /** „Wróć do bieżącego” — podaj tylko, gdy widoczny okres nie jest bieżący. */
  onCurrent?: () => void
  prevDisabled?: boolean
  nextDisabled?: boolean
}

/** Nawigacja okresu: ← tytuł → (+ „Wróć do bieżącego”). */
export function PeriodNav({ title, prevLabel, nextLabel, onShift, onCurrent, prevDisabled, nextDisabled }: PeriodNavProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Button variant="outline" size="icon" aria-label={prevLabel} disabled={prevDisabled} onClick={() => onShift(-1)}>
        <Icon icon={ChevronLeft} size={20} />
      </Button>
      <div className="flex min-w-0 flex-1 flex-col items-center">
        <h2 aria-live="polite" className="text-center font-display text-base font-semibold">
          {title}
        </h2>
        {onCurrent ? (
          <Button variant="link" className="min-h-11" onClick={onCurrent}>
            Wróć do bieżącego
          </Button>
        ) : null}
      </div>
      <Button variant="outline" size="icon" aria-label={nextLabel} disabled={nextDisabled} onClick={() => onShift(1)}>
        <Icon icon={ChevronRight} size={20} />
      </Button>
    </div>
  )
}
