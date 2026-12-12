import { z } from 'zod'
import { isValidDay } from '../date'

const dayString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
export const statsRangeSchema = z.enum(['week', 'month', 'year'])

export const statsQuerySchema = z.object({
  range: statsRangeSchema.default('week'),
  date: z.string().refine(isValidDay, 'Podaj poprawną datę.').optional(),
})

const rate = z.number().int().min(0).max(100).nullable()

export const statsResponseSchema = z.object({
  range: statsRangeSchema,
  from: dayString,
  to: dayString,
  prevFrom: dayString,
  prevTo: dayString,
  /** Brak jakichkolwiek danych w okresie (ekran pokazuje stan pusty). */
  hasData: z.boolean(),
  habits: z.object({
    /** Realizacja nawyków 0–100 % (null = brak dni należnych). */
    rate,
    prevRate: rate,
    /** Różnica w punktach procentowych względem poprzedniego okresu. */
    delta: z.number().int().nullable(),
  }),
  /** Realizacja wg dnia tygodnia (indeks 0 = pn); nawyki dzienne i wybranych dni. */
  weekdays: z.array(rate).length(7),
  series: z.object({
    unit: z.enum(['day', 'week']),
    points: z.array(z.object({ date: dayString, rate })),
  }),
  /** `open` = niezrobione zadania główne z terminem w okresie. */
  tasks: z.object({ done: z.number().int(), onTime: z.number().int(), late: z.number().int(), open: z.number().int() }),
  streaks: z.array(
    z.object({ habitId: z.number().int(), name: z.string(), unit: z.enum(['days', 'weeks']), length: z.number().int() }),
  ),
  mood: z.object({
    avgMood: z.number().nullable(),
    avgEnergy: z.number().nullable(),
    entries: z.number().int(),
    byMood: z.array(z.object({ mood: z.number().int().min(1).max(5), days: z.number().int(), avgRate: rate })),
  }),
})
export type StatsResponse = z.infer<typeof statsResponseSchema>
