import { and, asc, eq, ne, sql } from 'drizzle-orm'
import type { TagInput } from '@/shared/schemas/tasks'
import { MAX_TAGS } from '@/shared/tasks'
import type { Db } from '../client'
import { tags } from '../schema'

export function allTagsQuery(db: Db) {
  return db
    .select({ id: tags.id, name: tags.name, color: tags.color })
    .from(tags)
    .orderBy(sql`lower(${tags.name})`, asc(tags.id))
    .limit(MAX_TAGS + 50)
}

export function tagCountQuery(db: Db) {
  return db.select({ count: sql<number>`count(*)` }).from(tags)
}

/** Szukanie duplikatu bez względu na wielkość liter (indeks po lower(name)); `exceptId` pomija edytowany tag. */
export function tagByNameQuery(db: Db, name: string, exceptId?: number) {
  const sameName = sql`lower(${tags.name}) = lower(${name})`
  return db
    .select({ id: tags.id })
    .from(tags)
    .where(exceptId === undefined ? sameName : and(sameName, ne(tags.id, exceptId)))
    .limit(1)
}

export function insertTagQuery(db: Db, input: TagInput, now: string) {
  return db
    .insert(tags)
    .values({ name: input.name, color: input.color, createdAt: now })
    .returning({ id: tags.id, name: tags.name, color: tags.color })
}

export function updateTagQuery(db: Db, id: number, input: TagInput) {
  return db
    .update(tags)
    .set({ name: input.name, color: input.color })
    .where(eq(tags.id, id))
    .returning({ id: tags.id, name: tags.name, color: tags.color })
}

export function deleteTagQuery(db: Db, id: number) {
  return db.delete(tags).where(eq(tags.id, id)).returning({ id: tags.id })
}
