import { weekdayIndex } from '@/client/lib/date'
import { taskInputSchema, type RecurrenceInput, type TaskDetailDto, type TaskInput, type TaskInputRaw } from '@/shared/schemas/tasks'

export type RecurrenceKind = 'none' | RecurrenceInput['type']

export interface TaskFormValues {
  title: string
  notes: string
  date: string
  startTime: string
  durationMin: string
  priority: 'normal' | 'high'
  tagIds: number[]
  recurrence: RecurrenceKind
  weeklyDay: number
  weekdays: number[]
  monthDay: number
  /** Id celu jako tekst; '' = bez celu. */
  goalId: string
  /** Id projektu jako tekst; '' = bez projektu. */
  projectId: string
}

export type TaskFormErrors = Partial<Record<string, string>>

export function emptyTaskFormValues(overrides: Partial<TaskFormValues> = {}): TaskFormValues {
  return {
    title: '',
    notes: '',
    date: '',
    startTime: '',
    durationMin: '',
    priority: 'normal',
    tagIds: [],
    recurrence: 'none',
    weeklyDay: 0,
    weekdays: [0, 1, 2, 3, 4],
    monthDay: 1,
    goalId: '',
    projectId: '',
    ...overrides,
  }
}

export function valuesFromTask(task: TaskDetailDto): TaskFormValues {
  const base = emptyTaskFormValues()
  const rule = task.recurrence
  return {
    ...base,
    title: task.title,
    notes: task.notes ?? '',
    date: task.date ?? '',
    startTime: task.startTime ?? '',
    durationMin: task.durationMin === null ? '' : String(task.durationMin),
    priority: task.priority,
    tagIds: task.tagIds,
    recurrence: rule?.type ?? 'none',
    weeklyDay: rule?.type === 'weekly' ? rule.day : base.weeklyDay,
    weekdays: rule?.type === 'weekdays' ? [...rule.days] : base.weekdays,
    monthDay: rule?.type === 'monthly' ? rule.monthDay : base.monthDay,
    goalId: task.goalId === null ? '' : String(task.goalId),
    projectId: task.projectId === null ? '' : String(task.projectId),
  }
}

/** Podpowiada dzień tygodnia / dzień miesiąca z daty zadania (serwer zapisuje to, co przyszło). */
export function suggestRecurrence(values: TaskFormValues, kind: RecurrenceKind): TaskFormValues {
  const next = { ...values, recurrence: kind }
  if (!values.date) return next
  if (kind === 'weekly') next.weeklyDay = weekdayIndex(values.date)
  if (kind === 'monthly') next.monthDay = Number(values.date.slice(8, 10))
  if (kind === 'weekdays' && values.weekdays.length === 0) next.weekdays = [weekdayIndex(values.date)]
  return next
}

function recurrenceRaw(v: TaskFormValues): RecurrenceInput | null {
  switch (v.recurrence) {
    case 'daily':
      return { type: 'daily' }
    case 'weekly':
      return { type: 'weekly', day: v.weeklyDay }
    case 'weekdays':
      return { type: 'weekdays', days: v.weekdays }
    case 'monthly':
      return { type: 'monthly', monthDay: v.monthDay }
    default:
      return null
  }
}

export function toRawInput(v: TaskFormValues): TaskInputRaw {
  const duration = v.durationMin.trim()
  return {
    title: v.title,
    notes: v.notes,
    date: v.date === '' ? null : v.date,
    startTime: v.startTime === '' ? null : v.startTime,
    durationMin: duration === '' ? null : Number(duration),
    priority: v.priority,
    tagIds: v.tagIds,
    recurrence: recurrenceRaw(v),
    goalId: v.goalId === '' ? null : Number(v.goalId),
    projectId: v.projectId === '' ? null : Number(v.projectId),
  }
}

/** Waliduje formularz tym samym schematem Zod co serwer. */
export function validateTaskForm(v: TaskFormValues): { input: TaskInput } | { errors: TaskFormErrors } {
  const result = taskInputSchema.safeParse(toRawInput(v))
  if (result.success) return { input: result.data }
  const errors: TaskFormErrors = {}
  for (const issue of result.error.issues) {
    const key = issue.path.map(String).join('.') || 'form'
    errors[key] ??= issue.message
  }
  return { errors }
}
