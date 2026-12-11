CREATE TABLE `throttle` (
	`key` text PRIMARY KEY NOT NULL,
	`failures` integer DEFAULT 0 NOT NULL,
	`window_start` integer NOT NULL,
	`locked_until` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
DELETE FROM `settings` WHERE `key` IN ('login_throttle', 'setup_throttle');
