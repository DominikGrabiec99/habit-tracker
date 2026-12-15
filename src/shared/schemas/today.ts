import { z } from 'zod'
import { daySchema } from './common'
import { progressionSchema, scheduleSchema } from './habits'
import { goalDtoSchema } from './goals'
import { journalEntrySchema } from './journal'
import { planItemDtoSchema } from './plan'
import { tagDtoSchema, taskDtoSchema } from './tasks'

const todayHabitSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  icon: z.string(),
  color: z.string(),
  type: z.enum(['bool', 'quantity']),
  target: z.number().nullable(),
  unit: z.string().nullable(),
  step: z.number().nullable(),
  schedule: scheduleSchema,
  log: z.object({ status: z.enum(['done', 'partial', 'skipped', 'freeze']), value: z.number() }).nullable(),
  streakBefore: z.number().int(),
  streakCapped: z.boolean(),
  weekDone: z.number().int(),
  /** Propozycja podniesienia celu (nawyki ilościowe); starsze odpowiedzi/cache bez pola = brak. */
  progression: progressionSchema.default(null),
  /** Tylko klient: ustawiane przez optimistic update, gdy `streakBefore` przestało być wiarygodne (serwer tego nie wysyła). */
  streakStale: z.boolean().optional(),
})
/** Zakres wyboru dnia na ekranie Dziś: dziś ± 30 dni. */
export const TODAY_RANGE_DAYS = 30

/** `GET /api/today?date=` — brak daty = dziś. Zakres (względem dziś) sprawdza serwer i klient. */
export const todayQuerySchema = z.object({ date: daySchema.optional() })

export type TodayHabit = z.infer<typeof todayHabitSchema>

/** `z.object` usuwa nieznane klucze — pola dodane w kolejnych etapach (tasks, plan, journal) nie łamią klienta. */
export const todayResponseSchema = z.object({
  date: daySchema,
  habits: z.object({ items: z.array(todayHabitSchema) }),
  tasks: z
    .object({ items: z.array(taskDtoSchema), overdue: z.array(taskDtoSchema), tags: z.array(tagDtoSchema) })
    .default({ items: [], overdue: [], tags: [] }),
  plan: z.object({ items: z.array(planItemDtoSchema) }).default({ items: [] }),
  goals: z.object({ items: z.array(goalDtoSchema) }).default({ items: [] }),
  journal: journalEntrySchema.nullable().default(null),
})
export type TodayResponse = z.output<typeof todayResponseSchema>
