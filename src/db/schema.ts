import { sql, type InferSelectModel } from 'drizzle-orm'
import { check, index, integer, primaryKey, real, sqliteTable, text, uniqueIndex, type AnySQLiteColumn } from 'drizzle-orm/sqlite-core'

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
    /** Adres klienta (CF-Connecting-IP) — limit aktywnych wyzwań liczony per IP. */
    ip: text('ip'),
  },
  (t) => [index('auth_challenges_expires_at_idx').on(t.expiresAt), index('auth_challenges_ip_expires_idx').on(t.ip, t.expiresAt)],
)

/** Licznik nieudanych prób. Klucz: `setup` (globalny) albo `login:<ip>` (per IP). Czasy w ms od epoki. */
export const throttle = sqliteTable('throttle', {
  key: text('key').primaryKey(),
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

export const tasks = sqliteTable(
  'tasks',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    title: text('title').notNull(),
    notes: text('notes'),
    /** Dzień YYYY-MM-DD (Europe/Warsaw); NULL = bez daty. */
    date: text('date'),
    /** 'HH:MM' w Europe/Warsaw. */
    startTime: text('start_time'),
    durationMin: integer('duration_min'),
    priority: text('priority', { enum: ['normal', 'high'] }).notNull().default('normal'),
    status: text('status', { enum: ['todo', 'done'] }).notNull().default('todo'),
    /** Podzadanie wskazuje zadanie główne (jeden poziom). */
    parentId: integer('parent_id').references((): AnySQLiteColumn => tasks.id, { onDelete: 'cascade' }),
    recurrenceType: text('recurrence_type', { enum: ['daily', 'weekly', 'weekdays', 'monthly'] }),
    /** Maska dni (bit0 = pn) dla weekly/weekdays. */
    recurrenceDays: integer('recurrence_days'),
    recurrenceMonthDay: integer('recurrence_month_day'),
    /** Następne wystąpienie powtarzanego zadania (utworzone przy odhaczeniu). */
    nextTaskId: integer('next_task_id').references((): AnySQLiteColumn => tasks.id, { onDelete: 'set null' }),
    completedAt: text('completed_at'),
    /** Cel, do którego zadanie się wlicza (postęp celu ze źródła „zadania”). */
    goalId: integer('goal_id').references((): AnySQLiteColumn => goals.id, { onDelete: 'set null' }),
    /** Projekt, do którego zadanie należy (postęp projektu = zrobione / wszystkie zadania główne). */
    projectId: integer('project_id').references((): AnySQLiteColumn => projects.id, { onDelete: 'set null' }),
    sort: integer('sort').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('tasks_status_date_idx').on(t.status, t.date),
    index('tasks_goal_idx').on(t.goalId),
    index('tasks_project_idx').on(t.projectId),
    index('tasks_status_completed_idx').on(t.status, t.completedAt),
    index('tasks_parent_idx').on(t.parentId),
    check('tasks_priority_check', sql`${t.priority} IN ('normal','high')`),
    check('tasks_status_check', sql`${t.status} IN ('todo','done')`),
    check(
      'tasks_recurrence_type_check',
      sql`${t.recurrenceType} IN ('daily','weekly','weekdays','monthly')`,
    ),
  ],
)

export const tags = sqliteTable(
  'tags',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    color: text('color').notNull(),
    createdAt: text('created_at').notNull(),
  },
  // Unikalność bez względu na wielkość liter (ASCII) — jak COLLATE NOCASE.
  (t) => [uniqueIndex('tags_name_nocase_idx').on(sql`lower(${t.name})`)],
)

export const taskTags = sqliteTable(
  'task_tags',
  {
    taskId: integer('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    tagId: integer('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.taskId, t.tagId] }), index('task_tags_tag_idx').on(t.tagId)],
)

export type TaskRow = InferSelectModel<typeof tasks>
export type TagRow = InferSelectModel<typeof tags>

export const goals = sqliteTable(
  'goals',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    title: text('title').notNull(),
    period: text('period', { enum: ['month', 'week', 'day'] }).notNull(),
    /** Pierwszy dzień miesiąca / poniedziałek / dzień (YYYY-MM-DD, Europe/Warsaw). */
    periodStart: text('period_start').notNull(),
    /** Cel z okresu bezpośrednio wyżej (dzień → tydzień → miesiąc). */
    parentId: integer('parent_id').references((): AnySQLiteColumn => goals.id, { onDelete: 'set null' }),
    targetValue: real('target_value'),
    unit: text('unit'),
    /** Ręcznie wpisany postęp (źródło „manual”). */
    currentValue: real('current_value').notNull().default(0),
    source: text('source', { enum: ['manual', 'habit', 'tasks'] }).notNull().default('manual'),
    habitId: integer('habit_id').references(() => habits.id, { onDelete: 'set null' }),
    status: text('status', { enum: ['todo', 'done'] }).notNull().default('todo'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('goals_period_start_idx').on(t.period, t.periodStart),
    index('goals_parent_idx').on(t.parentId),
    index('goals_status_start_idx').on(t.status, t.periodStart),
    check('goals_period_check', sql`${t.period} IN ('month','week','day')`),
    check('goals_source_check', sql`${t.source} IN ('manual','habit','tasks')`),
    check('goals_status_check', sql`${t.status} IN ('todo','done')`),
  ],
)

/** Top 3 na dzień: dokładnie jedno z `task_id` / `goal_id`. */
export const dailyPlanItems = sqliteTable(
  'daily_plan_items',
  {
    date: text('date').notNull(),
    position: integer('position').notNull(),
    taskId: integer('task_id').references(() => tasks.id, { onDelete: 'cascade' }),
    goalId: integer('goal_id').references(() => goals.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.date, t.position] }),
    check('daily_plan_position_check', sql`${t.position} BETWEEN 1 AND 3`),
    check('daily_plan_target_check', sql`(${t.taskId} IS NULL) <> (${t.goalId} IS NULL)`),
  ],
)

export const journal = sqliteTable(
  'journal',
  {
    date: text('date').primaryKey(),
    note: text('note'),
    mood: integer('mood'),
    energy: integer('energy'),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    check('journal_mood_check', sql`${t.mood} IS NULL OR ${t.mood} BETWEEN 1 AND 5`),
    check('journal_energy_check', sql`${t.energy} IS NULL OR ${t.energy} BETWEEN 1 AND 5`),
  ],
)

export type GoalRow = InferSelectModel<typeof goals>
export type JournalRow = InferSelectModel<typeof journal>

/** Subskrypcje Web Push (jedna na urządzenie/przeglądarkę). */
export const pushSubscriptions = sqliteTable('push_subscriptions', {
  endpoint: text('endpoint').primaryKey(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  deviceName: text('device_name'),
  createdAt: text('created_at').notNull(),
  lastSuccessAt: text('last_success_at'),
  failureCount: integer('failure_count').notNull().default(0),
})

/** Dziennik wysłanych powiadomień z crona — idempotencja (typ + dzień + nawyk; 0 = bez nawyku). */
export const pushLog = sqliteTable(
  'push_log',
  {
    type: text('type', { enum: ['habit', 'morning', 'evening', 'weekly'] }).notNull(),
    date: text('date').notNull(),
    habitId: integer('habit_id').notNull().default(0),
    sentAt: text('sent_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.type, t.date, t.habitId] })],
)

export type PushSubscriptionRow = InferSelectModel<typeof pushSubscriptions>

/** Przegląd tygodnia: jeden wiersz na tydzień (week_start = poniedziałek, YYYY-MM-DD). */
export const weeklyReviews = sqliteTable('weekly_reviews', {
  weekStart: text('week_start').primaryKey(),
  wentWell: text('went_well'),
  toImprove: text('to_improve'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export type WeeklyReviewRow = InferSelectModel<typeof weeklyReviews>

export const projects = sqliteTable(
  'projects',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    description: text('description'),
    /** Termin projektu (YYYY-MM-DD, Europe/Warsaw). */
    dueDate: text('due_date'),
    status: text('status', { enum: ['active', 'done', 'archived'] }).notNull().default('active'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('projects_status_idx').on(t.status),
    check('projects_status_check', sql`${t.status} IN ('active','done','archived')`),
  ],
)

export const milestones = sqliteTable(
  'milestones',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    projectId: integer('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    dueDate: text('due_date'),
    /** Znacznik ISO (UTC) odhaczenia; NULL = niezrobiony. */
    doneAt: text('done_at'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('milestones_project_idx').on(t.projectId)],
)

export type ProjectRow = InferSelectModel<typeof projects>
export type MilestoneRow = InferSelectModel<typeof milestones>
