CREATE TABLE `accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`city` text NOT NULL,
	`phone` text NOT NULL,
	`events` integer NOT NULL,
	`updates` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `limits` (
	`address` text PRIMARY KEY NOT NULL,
	`expires` integer NOT NULL,
	`count` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `requests` (
	`id` text PRIMARY KEY NOT NULL,
	`account` text,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`kind` text NOT NULL,
	`topic` text NOT NULL,
	`note` text NOT NULL,
	`created` integer NOT NULL,
	`updated` integer NOT NULL,
	`status` text NOT NULL,
	`reply` text NOT NULL,
	`document` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `by_account` ON `requests` (`account`,`created`);--> statement-breakpoint
CREATE INDEX `by_created` ON `requests` (`created`);