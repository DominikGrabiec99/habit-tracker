CREATE TABLE `weekly_reviews` (
	`week_start` text PRIMARY KEY NOT NULL,
	`went_well` text,
	`to_improve` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
