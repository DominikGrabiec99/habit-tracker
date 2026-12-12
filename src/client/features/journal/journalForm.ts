import { journalInputSchema, type JournalEntry, type JournalInput } from '@/shared/schemas/journal'

export interface JournalValues {
  mood: number | null
  energy: number | null
  note: string
}

export type JournalErrors = Partial<Record<string, string>>

export function valuesFromEntry(entry: JournalEntry | null | undefined): JournalValues {
  return { mood: entry?.mood ?? null, energy: entry?.energy ?? null, note: entry?.note ?? '' }
}

/** Waliduje tym samym schematem Zod co serwer. */
export function validateJournal(values: JournalValues): { input: JournalInput } | { errors: JournalErrors } {
  const result = journalInputSchema.safeParse(values)
  if (result.success) return { input: result.data }
  const errors: JournalErrors = {}
  for (const issue of result.error.issues) errors[issue.path.map(String).join('.') || 'form'] ??= issue.message
  return { errors }
}

/** „Nastrój 4/5 · Energia 3/5” (pomija brakujące). */
export function formatScores(entry: Pick<JournalEntry, 'mood' | 'energy'>): string {
  return [entry.mood !== null ? `Nastrój ${entry.mood}/5` : null, entry.energy !== null ? `Energia ${entry.energy}/5` : null].filter(Boolean).join(' · ')
}
