import { Minus, Plus } from 'lucide-react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { cn } from '@/client/lib/utils'

export interface StepperProps {
  /** Tekst wartości (już sformatowany, np. „3” albo „1,5 l”). */
  value: string
  onDecrement: () => void
  onIncrement: () => void
  decrementLabel: string
  incrementLabel: string
  decrementDisabled?: boolean
  incrementDisabled?: boolean
  className?: string
}

/** „− wartość +”: przyciski 44 px, wartość ogłaszana czytnikom ekranu (aria-live). */
export function Stepper({
  value,
  onDecrement,
  onIncrement,
  decrementLabel,
  incrementLabel,
  decrementDisabled,
  incrementDisabled,
  className,
}: StepperProps) {
  return (
    <div className={cn('flex items-center justify-between gap-3', className)}>
      <Button variant="outline" size="icon" aria-label={decrementLabel} onClick={onDecrement} disabled={decrementDisabled}>
        <Icon icon={Minus} size={20} />
      </Button>
      <output aria-live="polite" className="min-w-16 text-center font-display text-lg font-semibold">
        {value}
      </output>
      <Button variant="outline" size="icon" aria-label={incrementLabel} onClick={onIncrement} disabled={incrementDisabled}>
        <Icon icon={Plus} size={20} />
      </Button>
    </div>
  )
}
