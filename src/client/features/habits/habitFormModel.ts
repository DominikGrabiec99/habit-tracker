import { habitInputSchema, type HabitDto, type HabitInput } from '@/shared/schemas/habits'

export interface HabitFormValues {
  name: string
  type: 'bool' | 'quantity'
  target: string
  unit: string
  step: string
  scheduleType: 'daily' | 'weekdays' | 'per_week'
  days: number[]
  times: number
  reminderEnabled: boolean
  /** Zachowywana po wyłączeniu przełącznika, żeby ponowne włączenie przywróciło godzinę. */
  reminderTime: string
  /** Klucz z `HABIT_ICONS` albo emoji. */
  icon: string
  /** Klucz z `HABIT_COLORS` albo własny `#rrggbb`. */
  color: string
  category: string
}

export type HabitFormErrors = Partial<Record<string, string>>

export function emptyFormValues(): HabitFormValues {
  return {
    name: '',
    type: 'bool',
    target: '',
    unit: '',
    step: '',
    scheduleType: 'daily',
    days: [0, 1, 2, 3, 4],
    times: 3,
    reminderEnabled: false,
    reminderTime: '',
    icon: 'check',
    color: 'green',
    category: '',
  }
}

const decimalText = (n: number | null) => (n === null ? '' : String(n).replace('.', ','))

export function valuesFromHabit(habit: HabitDto): HabitFormValues {
  const base = emptyFormValues()
  return {
    ...base,
    name: habit.name,
    type: habit.type,
    target: decimalText(habit.target),
    unit: habit.unit ?? '',
    step: decimalText(habit.step),
    scheduleType: habit.schedule.type,
    days: habit.schedule.type === 'weekdays' ? habit.schedule.days : base.days,
    times: habit.schedule.type === 'per_week' ? habit.schedule.times : base.times,
    reminderEnabled: habit.reminderTime !== null,
    reminderTime: habit.reminderTime ?? '',
    icon: habit.icon,
    color: habit.color,
    category: habit.category ?? '',
  }
}

function toRaw(v: HabitFormValues) {
  const schedule =
    v.scheduleType === 'daily'
      ? { type: 'daily' }
      : v.scheduleType === 'weekdays'
        ? { type: 'weekdays', days: v.days }
        : { type: 'per_week', times: v.times }
  const common = {
    name: v.name,
    icon: v.icon,
    color: v.color,
    category: v.category,
    reminderTime: v.reminderEnabled ? v.reminderTime : null,
    schedule,
  }
  return v.type === 'bool'
    ? { ...common, type: 'bool' }
    : { ...common, type: 'quantity', target: v.target, unit: v.unit, step: v.step }
}

/** Waliduje formularz tym samym schematem Zod co serwer; błędy pod ścieżkami pól (np. `schedule.days`). */
export function validateHabitForm(v: HabitFormValues): { input: HabitInput } | { errors: HabitFormErrors } {
  const result = habitInputSchema.safeParse(toRaw(v))
  if (result.success) return { input: result.data }
  const errors: HabitFormErrors = {}
  for (const issue of result.error.issues) {
    const key = issue.path.map(String).join('.') || 'form'
    errors[key] ??= issue.message
  }
  return { errors }
}
