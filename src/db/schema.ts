import { sql, type InferSelectModel } from 'drizzle-orm'
import { check, index, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core'

// Znaczniki czasu: TEXT w formacie ISO 8601 (UTC).

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const sessions = sqliteTable(
  'sessions',
  {
    /** sha256 (hex) tokenu z ciasteczka — sam token nigdy nie trafia do bazy. */
    id: text('id').primaryKey(),
    deviceName: text('device_name'),
    createdAt: text('created_at').notNull(),
    lastSeenAt: text('last_seen_at').notNull(),
    expiresAt: text('expires_at').notNull(),
  },
  (t) => [index('sessions_expires_at_idx').on(t.expiresAt)],
)

export const passkeys = sqliteTable('passkeys', {
  credentialId: text('credential_id').primaryKey(),
  publicKey: text('public_key').notNull(),
  counter: integer('counter').notNull().default(0),
  transports: text('transports'),
  deviceName: text('device_name'),
  createdAt: text('created_at').notNull(),
  lastUsedAt: text('last_used_at'),
})

export const authChallenges = sqliteTable(
  'auth_challenges',
  {
    id: text('id').primaryKey(),
    challenge: text('challenge').notNull(),
    purpose: text('purpose', { enum: ['register', 'login'] }).notNull(),
    expiresAt: text('expires_at').notNull(),
  },
  (t) => [index('auth_challenges_expires_at_idx').on(t.expiresAt)],
)

/** Licznik nieudanych prób (logowanie hasłem / kod konfiguracji). Czasy w ms od epoki. */
export const throttle = sqliteTable('throttle', {
  key: text('key', { enum: ['login', 'setup'] }).primaryKey(),
  failures: integer('failures').notNull().default(0),
  windowStart: integer('window_start').notNull(),
  lockedUntil: integer('locked_until').notNull().default(0),
})

export const habits = sqliteTable(
  'habits',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    icon: text('icon').notNull(),
    color: text('color').notNull(),
    category: text('category'),
    type: text('type', { enum: ['bool', 'quantity'] }).notNull(),
    target: real('target'),
    unit: text('unit'),
    step: real('step'),
    scheduleType: text('schedule_type', { enum: ['daily', 'weekdays', 'per_week'] }).notNull(),
    /** Maska bitowa dni (bit0 = pn ... bit6 = nd); NULL dla per_week. */
    scheduleDays: integer('schedule_days'),
    perWeek: integer('per_week'),
    /** 'HH:MM' w Europe/Warsaw (wysyłka push w etapie 6). */
    reminderTime: text('reminder_time'),
    sort: integer('sort').notNull(),
    startDate: text('start_date').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
    archivedAt: text('archived_at'),
  },
  (t) => [
    index('habits_archived_sort_idx').on(t.archivedAt, t.sort),
    check('habits_type_check', sql`${t.type} IN ('bool','quantity')`),
    check('habits_schedule_type_check', sql`${t.scheduleType} IN ('daily','weekdays','per_week')`),
  ],
)

export const habitLogs = sqliteTable(
  'habit_logs',
  {
    habitId: integer('habit_id')
      .notNull()
      .references(() => habits.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    value: real('value').notNull().default(0),
    status: text('status', { enum: ['done', 'partial', 'skipped', 'freeze'] }).notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.habitId, t.date] }),
    index('habit_logs_date_idx').on(t.date),
    check('habit_logs_status_check', sql`${t.status} IN ('done','partial','skipped','freeze')`),
  ],
)

export type HabitRow = InferSelectModel<typeof habits>
export type HabitLogRow = InferSelectModel<typeof habitLogs>
