import { periodStartFor } from '@/shared/goals'
import { goalInputSchema, type GoalDto, type GoalInput, type GoalInputRaw, type GoalPeriod, type GoalSource } from '@/shared/schemas/goals'

export interface GoalFormValues {
  title: string
  period: GoalPeriod
  /** Początek okresu (przy tworzeniu liczony z dnia odniesienia i okresu). */
  periodStart: string
  parentId: string
  targetValue: string
  unit: string
  source: GoalSource
  habitId: string
  currentValue: string
}

export type GoalFormErrors = Partial<Record<string, string>>

export function emptyGoalFormValues(period: GoalPeriod, anchorDay: string): GoalFormValues {
  return {
    title: '',
    period,
    periodStart: periodStartFor(period, anchorDay),
    parentId: '',
    targetValue: '',
    unit: '',
    source: 'manual',
    habitId: '',
    currentValue: '',
  }
}

function numberText(value: number | null): string {
  return value === null ? '' : String(value).replace('.', ',')
}

export function valuesFromGoal(goal: GoalDto): GoalFormValues {
  return {
    title: goal.title,
    period: goal.period,
    periodStart: goal.periodStart,
    parentId: goal.parentId === null ? '' : String(goal.parentId),
    targetValue: numberText(goal.targetValue),
    unit: goal.unit ?? '',
    source: goal.source,
    habitId: goal.habitId === null ? '' : String(goal.habitId),
    currentValue: goal.source === 'manual' && goal.value > 0 ? numberText(goal.value) : '',
  }
}

/** Puste pole = brak wartości; tekst nieliczbowy daje NaN (schemat zwróci „Podaj liczbę.”). */
function parseNumber(text: string): number | null {
  const trimmed = text.trim().replace(',', '.')
  return trimmed === '' ? null : Number(trimmed)
}

export function toRawInput(v: GoalFormValues): GoalInputRaw {
  return {
    title: v.title,
    period: v.period,
    periodStart: v.periodStart,
    parentId: v.period === 'month' || v.parentId === '' ? null : Number(v.parentId),
    targetValue: parseNumber(v.targetValue),
    unit: v.unit,
    source: v.source,
    habitId: v.source === 'habit' && v.habitId !== '' ? Number(v.habitId) : null,
    currentValue: v.source === 'manual' ? (parseNumber(v.currentValue) ?? 0) : 0,
  }
}

/** Waliduje formularz tym samym schematem Zod co serwer. */
export function validateGoalForm(v: GoalFormValues): { input: GoalInput } | { errors: GoalFormErrors } {
  const result = goalInputSchema.safeParse(toRawInput(v))
  if (result.success) return { input: result.data }
  const errors: GoalFormErrors = {}
  for (const issue of result.error.issues) {
    const key = issue.path.map(String).join('.') || 'form'
    errors[key] ??= issue.message
  }
  return { errors }
}
