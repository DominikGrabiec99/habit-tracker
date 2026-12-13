import { TrendingUp } from 'lucide-react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { formatNumber } from '@/client/lib/format'
import { cn } from '@/client/lib/utils'
import { useRaiseTarget } from './hooks'

export interface ProgressionNoticeProps {
  habitId: number
  habitName: string
  unit: string | null
  suggestedTarget: number
  /** Gdy podane — pokazuje przycisk zamknięcia (karta Dziś). */
  onDismiss?: () => void
  className?: string
}

/** Dyskretna propozycja „Cel osiągany od tygodnia — podnieść do X?”; akceptacja = zwykła zmiana celu. */
export function ProgressionNotice({ habitId, habitName, unit, suggestedTarget, onDismiss, className }: ProgressionNoticeProps) {
  const raise = useRaiseTarget()
  const text = `${formatNumber(suggestedTarget)}${unit ? ` ${unit}` : ''}`
  return (
    <div
      role="region"
      aria-label={`Propozycja celu: ${habitName}`}
      className={cn('flex flex-col gap-2 rounded-ctl border border-line bg-accent p-3 text-sm', className)}
    >
      <p className="flex items-start gap-2">
        <Icon icon={TrendingUp} size={18} className="mt-0.5 shrink-0 text-primary" />
        <span className="min-w-0">
          <span className="font-medium">{habitName}:</span> cel osiągany od tygodnia — podnieść do {text}?
        </span>
      </p>
      <div className="flex items-center justify-end gap-2">
        {onDismiss ? (
          <Button variant="ghost" onClick={onDismiss} aria-label={`Zamknij propozycję: ${habitName}`}>
            Zamknij
          </Button>
        ) : null}
        <Button loading={raise.isPending} loadingText="Zapisywanie…" onClick={() => raise.mutate({ id: habitId, target: suggestedTarget })}>
          Podnieś
        </Button>
      </div>
    </div>
  )
}
