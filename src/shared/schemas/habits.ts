import { z } from 'zod'
import { daySchema, timeSchema } from './common'
import { HABIT_COLORS, HABIT_ICONS, isSingleEmoji } from '../habits'
import { VALUES_RANGES } from '../habitValues'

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
const reminderTime = timeSchema
  .nullish()
  .transform((v) => v ?? null)

/** Klucz ikony lucide albo dokładnie jedno emoji. */
const icon = z
  .string()
  .refine((v) => (HABIT_ICONS as readonly string[]).includes(v) || isSingleEmoji(v), 'Wybierz ikonę albo wpisz jedno emoji.')

/** Klucz z palety albo własny kolor `#rrggbb` (zapisywany małymi literami). */
const color = z.union(
  [
    z.enum(HABIT_COLORS),
    z
      .string()
      .regex(/^#[0-9a-f]{6}$/i)
      .transform((v) => v.toLowerCase()),
  ],
  'Wybierz kolor.',
)

const base = {
  name,
  icon,
  color,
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


const logDtoSchema = z.object({
  date: daySchema,
  status: z.enum(['done', 'partial', 'skipped', 'freeze']),
  value: z.number(),
})
export type LogDto = z.infer<typeof logDtoSchema>

const habitDtoSchema = z.object({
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
  startDate: daySchema,
  archivedAt: z.string().nullable(),
})
export type HabitDto = z.infer<typeof habitDtoSchema>

const habitListItemSchema = habitDtoSchema.extend({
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
  week: z.object({ start: daySchema, end: daySchema, today: daySchema }),
})
export type HabitsListResponse = z.infer<typeof habitsListResponseSchema>

/** Propozycja podniesienia celu (cel osiągany przez ostatnie 7 należnych dni z rzędu). */
export const progressionSchema = z.object({ suggestedTarget: z.number() }).nullable()
export type Progression = z.infer<typeof progressionSchema>

export const habitDetailResponseSchema = z.object({
  habit: habitDtoSchema,
  progression: progressionSchema.default(null),
  stats: z.object({
    unit: z.enum(['days', 'weeks']),
    currentStreak: z.number().int(),
    longestStreak: z.number().int(),
    completionRate: z.number().nullable(),
  }),
  heatmap: z.object({ from: daySchema, to: daySchema, today: daySchema, logs: z.array(logDtoSchema) }),
})
export type HabitDetailResponse = z.infer<typeof habitDetailResponseSchema>

export const habitResponseSchema = z.object({ habit: habitDtoSchema })
export const logResponseSchema = z.object({ log: logDtoSchema })

export const habitValuesQuerySchema = z.object({ range: z.enum(VALUES_RANGES).default('30d') })

export const habitValuesResponseSchema = z.object({
  range: z.enum(VALUES_RANGES),
  from: daySchema,
  to: daySchema,
  target: z.number().nullable(),
  unit: z.string().nullable(),
  /** 30d: jeden punkt na dzień; 12w: jeden na tydzień (`date` = poniedziałek). `value` null = dzień/tydzień poza rachunkiem. */
  points: z.array(z.object({ date: daySchema, value: z.number().nullable() })),
  /** Średnia dzienna z dni należnych (bez „dzień wolny”/„pominięte”); null = brak takich dni. */
  average: z.number().nullable(),
  /** % dni należnych z osiągniętym celem. */
  achievedRate: z.number().int().nullable(),
  /** Średnia z poprzedniego okresu o tej samej długości i różnica `average - prevAverage`. */
  prevAverage: z.number().nullable(),
  delta: z.number().nullable(),
  /** Dni należne w bieżącym okresie wchodzące do średniej (do stanu „Za mało danych”). */
  days: z.number().int(),
})
export type HabitValuesResponse = z.infer<typeof habitValuesResponseSchema>
