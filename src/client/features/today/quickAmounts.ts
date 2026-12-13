import { formatNumber } from '@/client/lib/format'
import { round3 } from '@/shared/habits'

export interface QuickAmount {
  key: string
  label: string
  /** Nowa wartość wpisu po wybraniu chipa. */
  value: number
}

const MULTIPLES = [1, 2, 4] as const

/**
 * Szybkie kwoty w arkuszu wpisu: +krok, +2×krok, +4×krok od bieżącej wartości oraz „Do celu” (ustawia cel) —
 * „Do celu” tylko, gdy cel nie jest jeszcze osiągnięty (inaczej obniżałby wartość).
 */
export function quickAmounts(current: number, step: number, target: number, unit: string): QuickAmount[] {
  const chips = MULTIPLES.map((n) => ({
    key: `x${n}`,
    label: `+${formatNumber(round3(step * n))}${unit ? ` ${unit}` : ''}`,
    value: round3(current + step * n),
  }))
  return current < target ? [...chips, { key: 'target', label: 'Do celu', value: target }] : chips
}
