import { and, asc, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm'
import type { Db } from '../client'
import { habits, pushLog, pushSubscriptions, tasks } from '../schema'

export const MAX_SUBSCRIPTIONS = 20
/** Po tylu kolejnych porażkach (5xx/sieć) subskrypcja jest usuwana. */
export const MAX_FAILURES = 10

export function listSubscriptionsQuery(db: Db) {
  return db.select().from(pushSubscriptions).orderBy(asc(pushSubscriptions.createdAt)).limit(MAX_SUBSCRIPTIONS)
}

export function upsertSubscriptionQuery(
  db: Db,
  sub: { endpoint: string; p256dh: string; auth: string; deviceName: string | null },
  now: string,
) {
  return db
    .insert(pushSubscriptions)
    .values({ ...sub, createdAt: now })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { p256dh: sub.p256dh, auth: sub.auth, deviceName: sub.deviceName, failureCount: 0 },
    })
}

export function deleteSubscriptionQuery(db: Db, endpoint: string) {
  return db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint))
}

export function markPushSuccessQuery(db: Db, endpoint: string, now: string) {
  return db.update(pushSubscriptions).set({ lastSuccessAt: now, failureCount: 0 }).where(eq(pushSubscriptions.endpoint, endpoint))
}

export function markPushFailureQuery(db: Db, endpoint: string) {
  return db
    .update(pushSubscriptions)
    .set({ failureCount: sql`${pushSubscriptions.failureCount} + 1` })
    .where(eq(pushSubscriptions.endpoint, endpoint))
}

/** Rezerwuje wysyłkę (typ + dzień + nawyk); puste RETURNING = już wysłane w tym dniu. */
export function claimPushLogQuery(db: Db, type: 'habit' | 'morning' | 'evening' | 'weekly', date: string, habitId: number, now: string) {
  return db
    .insert(pushLog)
    .values({ type, date, habitId, sentAt: now })
    .onConflictDoNothing()
    .returning({ type: pushLog.type })
}

export function prunePushLogQuery(db: Db, beforeDate: string) {
  return db.delete(pushLog).where(lt(pushLog.date, beforeDate))
}

/** Aktywne nawyki z przypomnieniem w oknie [from, to) (porównanie tekstowe „HH:MM”; indeks archived_at+sort). */
export function habitsWithReminderInWindowQuery(db: Db, from: string, to: string) {
  return db
    .select({
      id: habits.id,
      name: habits.name,
      scheduleType: habits.scheduleType,
      scheduleDays: habits.scheduleDays,
      perWeek: habits.perWeek,
    })
    .from(habits)
    .where(and(isNull(habits.archivedAt), gte(habits.reminderTime, from), lt(habits.reminderTime, to)))
    .orderBy(habits.sort, habits.id)
    .limit(50)
}

/** Liczba otwartych zadań głównych z datą = dziś (indeks status+date). */
export function countOpenTasksForDayQuery(db: Db, day: string) {
  return db
    .select({ n: sql<number>`count(*)` })
    .from(tasks)
    .where(and(eq(tasks.status, 'todo'), eq(tasks.date, day), sql`+${tasks.parentId} IS NULL`))
}

/** Usuwa subskrypcje z podanej listy, które przekroczyły limit kolejnych porażek. */
export function deleteExhaustedSubscriptionsQuery(db: Db, endpoints: string[]) {
  return db.delete(pushSubscriptions).where(and(inArray(pushSubscriptions.endpoint, endpoints), gte(pushSubscriptions.failureCount, MAX_FAILURES)))
}

/** Liczba subskrypcji i informacja, czy dany endpoint już istnieje (limit przy zapisie). */
export function subscriptionStatsQuery(db: Db, endpoint: string) {
  return db
    .select({ n: sql<number>`count(*)`, existing: sql<number>`coalesce(sum(${pushSubscriptions.endpoint} = ${endpoint}), 0)` })
    .from(pushSubscriptions)
}
