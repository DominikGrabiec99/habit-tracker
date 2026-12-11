import { z } from 'zod'
import { HABIT_COLORS, HABIT_ICONS } from '../habits'

const decimal = z.preprocess(
  (v) => (typeof v === 'string' ? Number(v.trim().replace(',', '.')) : v),
  z.number({ error: 'Podaj liczbę.' }).positive('Wartość musi być większa od 0.').max(100000, 'Wartość jest zbyt duża.'),
)

export const scheduleSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('daily') }),
  z.object({
    type: z.literal('weekdays'),
    days: z
      .array(z.number().int().min(0).max(6))
      .min(1, 'Wybierz co najmniej jeden dzień.')
      .max(7)
      .refine((days) => new Set(days).size === days.length, 'Dni nie mogą się powtarzać.'),
  }),
  z.object({ type: z.literal('per_week'), times: z.number().int().min(1, 'Wybierz od 1 do 6 razy.').max(6, 'Wybierz od 1 do 6 razy.') }),
])
export type Schedule = z.infer<typeof scheduleSchema>

const name = z.string().trim().min(1, 'Podaj nazwę nawyku.').max(60, 'Nazwa może mieć najwyżej 60 znaków.')
const category = z
  .string()
  .trim()
  .max(30, 'Kategoria może mieć najwyżej 30 znaków.')
  .nullish()
  .transform((v) => (v ? v : null))
const reminderTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Podaj godzinę w formacie GG:MM.')
  .nullish()
  .transform((v) => v ?? null)

const base = {
  name,
  icon: z.enum(HABIT_ICONS),
  color: z.enum(HABIT_COLORS),
  category,
  reminderTime,
  schedule: scheduleSchema,
}

export const habitInputSchema = z.discriminatedUnion('type', [
  z.object({ ...base, type: z.literal('bool') }),
  z
    .object({
      ...base,
      type: z.literal('quantity'),
      target: decimal,
      unit: z.string().trim().min(1, 'Podaj jednostkę.').max(12, 'Jednostka może mieć najwyżej 12 znaków.'),
      step: decimal,
    })
    .refine((v) => v.step <= v.target, { path: ['step'], message: 'Krok nie może być większy niż cel.' }),
])
export type HabitInput = z.output<typeof habitInputSchema>

export const habitLogInputSchema = z.union([
  z.object({ status: z.enum(['done', 'skipped', 'freeze']) }),
  z.object({ value: z.number().min(0).max(1_000_000) }),
])
export type HabitLogInput = z.infer<typeof habitLogInputSchema>

export const reorderSchema = z.object({
  ids: z
    .array(z.number().int().positive())
    .min(1)
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length, 'Identyfikatory nie mogą się powtarzać.'),
})

const dayString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const logDtoSchema = z.object({
  date: dayString,
  status: z.enum(['done', 'partial', 'skipped', 'freeze']),
  value: z.number(),
})
export type LogDto = z.infer<typeof logDtoSchema>

export const habitDtoSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  icon: z.string(),
  color: z.string(),
  category: z.string().nullable(),
  type: z.enum(['bool', 'quantity']),
  target: z.number().nullable(),
  unit: z.string().nullable(),
  step: z.number().nullable(),
  schedule: scheduleSchema,
  reminderTime: z.string().nullable(),
  sort: z.number().int(),
  startDate: dayString,
  archivedAt: z.string().nullable(),
})
export type HabitDto = z.infer<typeof habitDtoSchema>

export const habitListItemSchema = habitDtoSchema.extend({
  weekLogs: z.array(logDtoSchema),
  currentStreak: z.number().int(),
  /** Obecna seria sięga początku okna liczenia (np. 120 dni) — UI pokazuje „120+”. */
  currentStreakCapped: z.boolean(),
  weekDone: z.number().int(),
})
export type HabitListItem = z.infer<typeof habitListItemSchema>

export const habitsListResponseSchema = z.object({
  active: z.array(habitListItemSchema),
  archived: z.array(
    z.object({ id: z.number().int(), name: z.string(), icon: z.string(), color: z.string(), archivedAt: z.string() }),
  ),
  week: z.object({ start: dayString, end: dayString, today: dayString }),
})
export type HabitsListResponse = z.infer<typeof habitsListResponseSchema>

export const habitDetailResponseSchema = z.object({
  habit: habitDtoSchema,
  stats: z.object({
    unit: z.enum(['days', 'weeks']),
    currentStreak: z.number().int(),
    longestStreak: z.number().int(),
    completionRate: z.number().nullable(),
  }),
  heatmap: z.object({ from: dayString, to: dayString, today: dayString, logs: z.array(logDtoSchema) }),
})
export type HabitDetailResponse = z.infer<typeof habitDetailResponseSchema>

export const habitResponseSchema = z.object({ habit: habitDtoSchema })
export const logResponseSchema = z.object({ log: logDtoSchema })
