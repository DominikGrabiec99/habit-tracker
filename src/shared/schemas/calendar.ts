import { z } from 'zod'
import { timeSchema } from './common'
import { diffDays, isValidDay } from '../date'
import { tagDtoSchema, taskDtoSchema } from './tasks'

/** Najdłuższy zakres: siatka miesiąca 6 × 7 dni. */
const CALENDAR_MAX_DAYS = 42
/** Nawyki dołączamy tylko do zakresów dnia / tygodnia. */
export const CALENDAR_HABITS_MAX_DAYS = 7
/** Limit zadań w jednej odpowiedzi (`truncated` przy przekroczeniu). */
export const CALENDAR_TASK_LIMIT = 600

const day = z.string().refine(isValidDay, 'Podaj poprawną datę.')

export const calendarQuerySchema = z
  .object({ from: day, to: day })
  .superRefine((v, ctx) => {
    if (!isValidDay(v.from) || !isValidDay(v.to)) return
    const span = diffDays(v.from, v.to)
    if (span < 0) ctx.addIssue({ code: 'custom', path: ['to'], message: 'Koniec zakresu jest przed początkiem.' })
    else if (span + 1 > CALENDAR_MAX_DAYS) ctx.addIssue({ code: 'custom', path: ['to'], message: `Zakres może mieć najwyżej ${CALENDAR_MAX_DAYS} dni.` })
  })

const calendarHabitSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  icon: z.string(),
  color: z.string(),
  /** Maska dni (bit0 = pn ... bit6 = nd). */
  days: z.number().int(),
  startDate: z.string(),
})
export type CalendarHabit = z.infer<typeof calendarHabitSchema>

export const calendarResponseSchema = z.object({
  from: z.string(),
  to: z.string(),
  today: z.string(),
  items: z.array(taskDtoSchema),
  tags: z.array(tagDtoSchema),
  habits: z.array(calendarHabitSchema).default([]),
  truncated: z.boolean().default(false),
})
export type CalendarResponse = z.output<typeof calendarResponseSchema>

/** Zmiana terminu (przeciąganie): godzina `null` = zadanie całodniowe (czas trwania jest wtedy czyszczony). */
export const scheduleInputSchema = z.object({ date: day, startTime: timeSchema.nullable() })
export type ScheduleInput = z.infer<typeof scheduleInputSchema>

export const icsLinkResponseSchema = z.object({ url: z.string().nullable() })
export type IcsLinkResponse = z.infer<typeof icsLinkResponseSchema>
