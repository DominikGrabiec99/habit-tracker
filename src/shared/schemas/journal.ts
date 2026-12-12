import { z } from 'zod'
import { JOURNAL_NOTE_MAX } from '../goals'

const dayString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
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
  date: dayString,
  note: z.string().nullable(),
  mood: z.number().int().nullable(),
  energy: z.number().int().nullable(),
})
export type JournalEntry = z.infer<typeof journalEntrySchema>

export const journalQuerySchema = z.object({ cursor: dayString.optional() })
export const journalListResponseSchema = z.object({ items: z.array(journalEntrySchema), nextCursor: dayString.nullable() })
export type JournalListResponse = z.infer<typeof journalListResponseSchema>
/** `entry: null` — brak wpisu z danego dnia. */
export const journalEntryResponseSchema = z.object({ entry: journalEntrySchema.nullable() })
