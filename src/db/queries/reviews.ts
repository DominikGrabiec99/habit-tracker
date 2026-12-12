import { and, desc, eq, gte, lte } from 'drizzle-orm'
import type { ReviewInput } from '@/shared/schemas/reviews'
import type { Db } from '../client'
import { weeklyReviews } from '../schema'

const fields = {
  weekStart: weeklyReviews.weekStart,
  wentWell: weeklyReviews.wentWell,
  toImprove: weeklyReviews.toImprove,
  updatedAt: weeklyReviews.updatedAt,
}

export function reviewQuery(db: Db, weekStart: string) {
  return db.select(fields).from(weeklyReviews).where(eq(weeklyReviews.weekStart, weekStart)).limit(1)
}

/** Przeglądy z zakresu tygodni (PK `week_start`), najnowsze pierwsze. */
export function reviewsInRangeQuery(db: Db, from: string, to: string) {
  return db
    .select(fields)
    .from(weeklyReviews)
    .where(and(gte(weeklyReviews.weekStart, from), lte(weeklyReviews.weekStart, to)))
    .orderBy(desc(weeklyReviews.weekStart))
    .limit(10)
}

export function upsertReviewQuery(db: Db, weekStart: string, input: ReviewInput, now: string) {
  const values = { wentWell: input.wentWell, toImprove: input.toImprove, updatedAt: now }
  return db
    .insert(weeklyReviews)
    .values({ weekStart, createdAt: now, ...values })
    .onConflictDoUpdate({ target: weeklyReviews.weekStart, set: values })
}

export function deleteReviewQuery(db: Db, weekStart: string) {
  return db.delete(weeklyReviews).where(eq(weeklyReviews.weekStart, weekStart))
}
