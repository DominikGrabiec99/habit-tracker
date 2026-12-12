CREATE TABLE `daily_plan_items` (
	`date` text NOT NULL,
	`position` integer NOT NULL,
	`task_id` integer,
	`goal_id` integer,
	PRIMARY KEY(`date`, `position`),
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "daily_plan_position_check" CHECK("daily_plan_items"."position" BETWEEN 1 AND 3),
	CONSTRAINT "daily_plan_target_check" CHECK(("daily_plan_items"."task_id" IS NULL) <> ("daily_plan_items"."goal_id" IS NULL))
);
--> statement-breakpoint
CREATE TABLE `goals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`period` text NOT NULL,
	`period_start` text NOT NULL,
	`parent_id` integer,
	`target_value` real,
	`unit` text,
	`current_value` real DEFAULT 0 NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`habit_id` integer,
	`status` text DEFAULT 'todo' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`parent_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`habit_id`) REFERENCES `habits`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "goals_period_check" CHECK("goals"."period" IN ('month','week','day')),
	CONSTRAINT "goals_source_check" CHECK("goals"."source" IN ('manual','habit','tasks')),
	CONSTRAINT "goals_status_check" CHECK("goals"."status" IN ('todo','done'))
);
--> statement-breakpoint
CREATE INDEX `goals_period_start_idx` ON `goals` (`period`,`period_start`);--> statement-breakpoint
CREATE INDEX `goals_parent_idx` ON `goals` (`parent_id`);--> statement-breakpoint
CREATE INDEX `goals_status_start_idx` ON `goals` (`status`,`period_start`);--> statement-breakpoint
CREATE TABLE `journal` (
	`date` text PRIMARY KEY NOT NULL,
	`note` text,
	`mood` integer,
	`energy` integer,
	`updated_at` text NOT NULL,
	CONSTRAINT "journal_mood_check" CHECK("journal"."mood" IS NULL OR "journal"."mood" BETWEEN 1 AND 5),
	CONSTRAINT "journal_energy_check" CHECK("journal"."energy" IS NULL OR "journal"."energy" BETWEEN 1 AND 5)
);
--> statement-breakpoint
ALTER TABLE `tasks` ADD `goal_id` integer REFERENCES goals(id) ON DELETE SET NULL;--> statement-breakpoint
CREATE INDEX `tasks_goal_idx` ON `tasks` (`goal_id`);