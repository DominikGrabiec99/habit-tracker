CREATE TABLE `push_log` (
	`type` text NOT NULL,
	`date` text NOT NULL,
	`habit_id` integer DEFAULT 0 NOT NULL,
	`sent_at` text NOT NULL,
	PRIMARY KEY(`type`, `date`, `habit_id`)
);
--> statement-breakpoint
CREATE TABLE `push_subscriptions` (
	`endpoint` text PRIMARY KEY NOT NULL,
	`p256dh` text NOT NULL,
	`auth` text NOT NULL,
	`device_name` text,
	`created_at` text NOT NULL,
	`last_success_at` text,
	`failure_count` integer DEFAULT 0 NOT NULL
);
