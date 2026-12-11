CREATE TABLE `habit_logs` (
	`habit_id` integer NOT NULL,
	`date` text NOT NULL,
	`value` real DEFAULT 0 NOT NULL,
	`status` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`habit_id`, `date`),
	FOREIGN KEY (`habit_id`) REFERENCES `habits`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "habit_logs_status_check" CHECK("habit_logs"."status" IN ('done','partial','skipped','freeze'))
);
--> statement-breakpoint
CREATE INDEX `habit_logs_date_idx` ON `habit_logs` (`date`);--> statement-breakpoint
CREATE TABLE `habits` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`icon` text NOT NULL,
	`color` text NOT NULL,
	`category` text,
	`type` text NOT NULL,
	`target` real,
	`unit` text,
	`step` real,
	`schedule_type` text NOT NULL,
	`schedule_days` integer,
	`per_week` integer,
	`reminder_time` text,
	`sort` integer NOT NULL,
	`start_date` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`archived_at` text,
	CONSTRAINT "habits_type_check" CHECK("habits"."type" IN ('bool','quantity')),
	CONSTRAINT "habits_schedule_type_check" CHECK("habits"."schedule_type" IN ('daily','weekdays','per_week'))
);
--> statement-breakpoint
CREATE INDEX `habits_archived_sort_idx` ON `habits` (`archived_at`,`sort`);