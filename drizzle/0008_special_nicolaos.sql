ALTER TABLE `auth_challenges` ADD `ip` text;--> statement-breakpoint
CREATE INDEX `auth_challenges_ip_expires_idx` ON `auth_challenges` (`ip`,`expires_at`);