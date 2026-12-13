import { z } from 'zod'
import { daySchema } from './common'
import { JOURNAL_NOTE_MAX } from '../goals'

const scale = z
  .number('Wybierz wartość od 1 do 5.')
  .int('Wybierz wartość od 1 do 5.')
  .min(1, 'Wybierz wartość od 1 do 5.')
  .max(5, 'Wybierz wartość od 1 do 5.')
  .nullish()
  .transform((v) => v ?? null)

export const journalInputSchema = z.object({
  note: z
    .string()
    .trim()
    .max(JOURNAL_NOTE_MAX, `Notatka może mieć najwyżej ${JOURNAL_NOTE_MAX} znaków.`)
    .nullish()
    .transform((v) => (v ? v : null)),
  mood: scale,
  energy: scale,
})
export type JournalInput = z.output<typeof journalInputSchema>
export type JournalInputRaw = z.input<typeof journalInputSchema>

export const journalEntrySchema = z.object({
  date: daySchema,
  note: z.string().nullable(),
  mood: z.number().int().nullable(),
  energy: z.number().int().nullable(),
})
export type JournalEntry = z.infer<typeof journalEntrySchema>

export const journalQuerySchema = z.object({ cursor: daySchema.optional() })
export const journalListResponseSchema = z.object({ items: z.array(journalEntrySchema), nextCursor: daySchema.nullable() })
export type JournalListResponse = z.infer<typeof journalListResponseSchema>
/** `entry: null` — brak wpisu z danego dnia. */
export const journalEntryResponseSchema = z.object({ entry: journalEntrySchema.nullable() })
