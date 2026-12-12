import { z } from 'zod'
import { isValidDay } from '../date'
import {
  GOAL_TARGET_MAX,
  GOAL_TITLE_MAX,
  GOAL_UNIT_MAX,
  isPeriodStart,
  type GoalPeriod,
  type GoalSource,
} from '../goals'

const dayString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
export const goalPeriodSchema = z.enum(['month', 'week', 'day'])
export const goalSourceSchema = z.enum(['manual', 'habit', 'tasks'])

const nullableNumber = (message: string) =>
  z
    .number(message)
    .finite(message)
    .nullish()
    .transform((v) => v ?? null)

export const goalInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Podaj tytuł celu.')
      .max(GOAL_TITLE_MAX, `Tytuł może mieć najwyżej ${GOAL_TITLE_MAX} znaków.`),
    period: goalPeriodSchema,
    periodStart: z.string().refine(isValidDay, 'Podaj poprawną datę.'),
    parentId: z
      .number()
      .int()
      .positive()
      .nullish()
      .transform((v) => v ?? null),
    targetValue: nullableNumber('Podaj liczbę.').refine((v) => v === null || (v > 0 && v <= GOAL_TARGET_MAX), `Cel liczbowy: od 0 do ${GOAL_TARGET_MAX}.`),
    unit: z
      .string()
      .trim()
      .max(GOAL_UNIT_MAX, `Jednostka może mieć najwyżej ${GOAL_UNIT_MAX} znaków.`)
      .nullish()
      .transform((v) => (v ? v : null)),
    source: goalSourceSchema.default('manual'),
    habitId: z
      .number()
      .int()
      .positive()
      .nullish()
      .transform((v) => v ?? null),
    currentValue: z
      .number('Podaj liczbę.')
      .finite('Podaj liczbę.')
      .min(0, 'Wartość nie może być ujemna.')
      .max(GOAL_TARGET_MAX, 'Wartość jest za duża.')
      .default(0),
  })
  .superRefine((v, ctx) => {
    if (!isPeriodStart(v.period, v.periodStart)) {
      const message =
        v.period === 'month' ? 'Miesiąc zaczyna się pierwszego dnia.' : v.period === 'week' ? 'Tydzień zaczyna się w poniedziałek.' : 'Podaj poprawną datę.'
      ctx.addIssue({ code: 'custom', path: ['periodStart'], message })
    }
    if (v.source === 'habit') {
      if (v.habitId === null) ctx.addIssue({ code: 'custom', path: ['habitId'], message: 'Wybierz nawyk.' })
      if (v.targetValue === null) ctx.addIssue({ code: 'custom', path: ['targetValue'], message: 'Podaj cel liczbowy dla postępu z nawyku.' })
    } else if (v.habitId !== null) {
      ctx.addIssue({ code: 'custom', path: ['habitId'], message: 'Nawyk dotyczy tylko postępu z nawyku.' })
    }
  })
export type GoalInput = z.output<typeof goalInputSchema>
export type GoalInputRaw = z.input<typeof goalInputSchema>

export const goalProgressSchema = z.object({
  currentValue: z.number('Podaj liczbę.').finite('Podaj liczbę.').min(0, 'Wartość nie może być ujemna.').max(GOAL_TARGET_MAX, 'Wartość jest za duża.'),
})
export const goalStatusSchema = z.object({ status: z.enum(['todo', 'done']) })

export const goalsQuerySchema = z.object({
  period: goalPeriodSchema.default('week'),
  start: z
    .string()
    .refine(isValidDay, 'Podaj poprawną datę.')
    .optional(),
})

export const goalDtoSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  period: goalPeriodSchema,
  periodStart: dayString,
  periodEnd: dayString,
  parentId: z.number().int().nullable(),
  parentTitle: z.string().nullable(),
  targetValue: z.number().nullable(),
  unit: z.string().nullable(),
  source: goalSourceSchema,
  habitId: z.number().int().nullable(),
  habitName: z.string().nullable(),
  status: z.enum(['todo', 'done']),
  /** Wartość bieżąca: ręczna, liczba `done` nawyku w okresie albo liczba zrobionych zadań. */
  value: z.number(),
  /** Postęp 0–100 (liczony w SQL). */
  progress: z.number().int().min(0).max(100),
  /** Status done albo cel mierzalny doprowadzony do 100%. */
  done: z.boolean(),
  /** Cel ma własne źródło postępu (liczbowy albo z zadań). */
  measurable: z.boolean(),
  childCount: z.number().int(),
  taskCount: z.object({ total: z.number().int(), done: z.number().int() }),
})
export type GoalDto = z.infer<typeof goalDtoSchema>

export const goalsResponseSchema = z.object({
  period: goalPeriodSchema,
  start: dayString,
  end: dayString,
  items: z.array(goalDtoSchema),
  parents: z.array(goalDtoSchema),
  truncated: z.boolean().default(false),
})
export type GoalsResponse = z.infer<typeof goalsResponseSchema>

export const goalTaskDtoSchema = z.object({ id: z.number().int(), title: z.string(), status: z.enum(['todo', 'done']), date: dayString.nullable() })
export const goalDetailResponseSchema = z.object({ goal: goalDtoSchema, tasks: z.array(goalTaskDtoSchema) })
export type GoalDetailResponse = z.infer<typeof goalDetailResponseSchema>
export const goalResponseSchema = z.object({ goal: goalDtoSchema })

export const goalOptionSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  period: goalPeriodSchema,
  periodStart: dayString,
})
export type GoalOption = z.infer<typeof goalOptionSchema>
export const goalOptionsResponseSchema = z.object({ items: z.array(goalOptionSchema) })

export type { GoalPeriod, GoalSource }
