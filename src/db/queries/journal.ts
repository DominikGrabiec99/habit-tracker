import { desc, eq, lt } from 'drizzle-orm'
import { JOURNAL_PAGE_SIZE } from '@/shared/goals'
import type { JournalEntry, JournalInput } from '@/shared/schemas/journal'
import type { Db } from '../client'
import { journal } from '../schema'

const fields = { date: journal.date, note: journal.note, mood: journal.mood, energy: journal.energy }

export function journalEntryQuery(db: Db, date: string) {
  return db.select(fields).from(journal).where(eq(journal.date, date)).limit(1)
}

/** Strona wpisów (PK date, malejąco); `JOURNAL_PAGE_SIZE + 1`, by znać kolejną stronę. */
export function journalListQuery(db: Db, cursor: string | undefined) {
  const base = db.select(fields).from(journal)
  return (cursor ? base.where(lt(journal.date, cursor)) : base).orderBy(desc(journal.date)).limit(JOURNAL_PAGE_SIZE + 1)
}

export function upsertJournalQuery(db: Db, date: string, input: JournalInput, now: string) {
  const values = { note: input.note, mood: input.mood, energy: input.energy, updatedAt: now }
  return db
    .insert(journal)
    .values({ date, ...values })
    .onConflictDoUpdate({ target: journal.date, set: values })
}

export function deleteJournalQuery(db: Db, date: string) {
  return db.delete(journal).where(eq(journal.date, date))
}

export function isEmptyEntry(input: JournalInput): boolean {
  return input.note === null && input.mood === null && input.energy === null
}

export type { JournalEntry }
