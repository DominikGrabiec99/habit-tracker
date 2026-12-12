CREATE TABLE `tags` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`color` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tags_name_nocase_idx` ON `tags` (lower("name"));--> statement-breakpoint
CREATE TABLE `task_tags` (
	`task_id` integer NOT NULL,
	`tag_id` integer NOT NULL,
	PRIMARY KEY(`task_id`, `tag_id`),
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `task_tags_tag_idx` ON `task_tags` (`tag_id`);--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`notes` text,
	`date` text,
	`start_time` text,
	`duration_min` integer,
	`priority` text DEFAULT 'normal' NOT NULL,
	`status` text DEFAULT 'todo' NOT NULL,
	`parent_id` integer,
	`recurrence_type` text,
	`recurrence_days` integer,
	`recurrence_month_day` integer,
	`next_task_id` integer,
	`completed_at` text,
	`sort` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`parent_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`next_task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "tasks_priority_check" CHECK("tasks"."priority" IN ('normal','high')),
	CONSTRAINT "tasks_status_check" CHECK("tasks"."status" IN ('todo','done')),
	CONSTRAINT "tasks_recurrence_type_check" CHECK("tasks"."recurrence_type" IN ('daily','weekly','weekdays','monthly'))
);
--> statement-breakpoint
CREATE INDEX `tasks_status_date_idx` ON `tasks` (`status`,`date`);--> statement-breakpoint
CREATE INDEX `tasks_status_completed_idx` ON `tasks` (`status`,`completed_at`);--> statement-breakpoint
CREATE INDEX `tasks_parent_idx` ON `tasks` (`parent_id`);