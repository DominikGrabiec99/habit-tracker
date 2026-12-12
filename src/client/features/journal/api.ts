import { apiFetch } from '@/client/lib/api'
import { journalEntryResponseSchema, journalListResponseSchema, type JournalInputRaw } from '@/shared/schemas/journal'

export const journalApi = {
  list: (cursor: string | null) =>
    apiFetch(`/api/journal${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, { schema: journalListResponseSchema }),
  entry: (date: string) => apiFetch(`/api/journal/${date}`, { schema: journalEntryResponseSchema }),
  save: (date: string, body: JournalInputRaw) =>
    apiFetch(`/api/journal/${date}`, { method: 'PUT', body, schema: journalEntryResponseSchema }),
}
