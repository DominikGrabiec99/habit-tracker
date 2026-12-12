import { z } from 'zod'

/** Liczba wpisów historii nawyków w jednej porcji eksportu (limit 10 ms CPU na wywołanie Workera). */
export const EXPORT_LOG_PAGE_SIZE = 5000

export const exportPartQuerySchema = z.discriminatedUnion('part', [
  z.object({ part: z.literal('core') }),
  z.object({
    part: z.literal('habitLogs'),
    /** Kursor `<habitId>:<YYYY-MM-DD>` — ostatni wiersz poprzedniej porcji (klucz główny habit_logs). */
    after: z
      .string()
      .regex(/^\d{1,9}:\d{4}-\d{2}-\d{2}$/)
      .optional(),
  }),
])
export type ExportPartQuery = z.infer<typeof exportPartQuerySchema>
