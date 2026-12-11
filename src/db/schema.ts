import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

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
