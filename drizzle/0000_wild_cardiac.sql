CREATE TABLE `scaffold_attendance` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`job` text NOT NULL,
	`worker` text NOT NULL,
	`data` text NOT NULL,
	`actor` text NOT NULL,
	`entered` text NOT NULL,
	`exited` text
);
--> statement-breakpoint
CREATE INDEX `idx_scaffold_attendance_owner_job` ON `scaffold_attendance` (`owner`,`job`);--> statement-breakpoint
CREATE TABLE `scaffold_dockets` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`worker` text NOT NULL,
	`worker_name` text NOT NULL,
	`job` text NOT NULL,
	`area` text NOT NULL,
	`docket` text NOT NULL,
	`direction` text NOT NULL,
	`code` text NOT NULL,
	`item` text NOT NULL,
	`stock_owner` text NOT NULL,
	`quantity` integer NOT NULL,
	`sound` integer NOT NULL,
	`quarantine` integer NOT NULL,
	`received_by` text NOT NULL,
	`notes` text NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_scaffold_dockets_owner_job` ON `scaffold_dockets` (`owner`,`job`);--> statement-breakpoint
CREATE INDEX `idx_scaffold_dockets_owner_created` ON `scaffold_dockets` (`owner`,`created`);--> statement-breakpoint
CREATE TABLE `scaffold_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`job` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`revision` text NOT NULL,
	`status` text NOT NULL,
	`object_key` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_scaffold_documents_owner_job` ON `scaffold_documents` (`owner`,`job`);--> statement-breakpoint
CREATE TABLE `scaffold_email_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`job` text NOT NULL,
	`event` text NOT NULL,
	`category` text NOT NULL,
	`recipient` text NOT NULL,
	`subject` text NOT NULL,
	`body` text NOT NULL,
	`status` text NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `scaffold_email_reports_event_unique` ON `scaffold_email_reports` (`event`);--> statement-breakpoint
CREATE INDEX `idx_scaffold_email_reports_owner_job` ON `scaffold_email_reports` (`owner`,`job`);--> statement-breakpoint
CREATE TABLE `scaffold_employees` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_scaffold_employee_owner_email` ON `scaffold_employees` (`owner`,`email`);--> statement-breakpoint
CREATE TABLE `scaffold_estimates` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`job` text NOT NULL,
	`list` text NOT NULL,
	`data` text NOT NULL,
	`totals` text NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_scaffold_estimates_owner_created` ON `scaffold_estimates` (`owner`,`created`);--> statement-breakpoint
CREATE TABLE `scaffold_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`client` text NOT NULL,
	`address` text NOT NULL,
	`scope` text NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_scaffold_jobs_owner` ON `scaffold_jobs` (`owner`,`created`);--> statement-breakpoint
CREATE TABLE `scaffold_lists` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`job` text NOT NULL,
	`status` text NOT NULL,
	`sources` text NOT NULL,
	`data` text NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_scaffold_lists_owner_job` ON `scaffold_lists` (`owner`,`job`);--> statement-breakpoint
CREATE TABLE `scaffold_operations` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`job` text NOT NULL,
	`kind` text NOT NULL,
	`data` text NOT NULL,
	`actor` text NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_scaffold_operations_owner_job` ON `scaffold_operations` (`owner`,`job`);--> statement-breakpoint
CREATE TABLE `scaffold_rates` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`data` text NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `scaffold_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`job` text NOT NULL,
	`list` text NOT NULL,
	`data` text NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_scaffold_requests_owner_created` ON `scaffold_requests` (`owner`,`created`);--> statement-breakpoint
CREATE TABLE `scaffold_team_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `scaffold_work_segments` (
	`id` text PRIMARY KEY NOT NULL,
	`shift` text NOT NULL,
	`owner` text NOT NULL,
	`worker` text NOT NULL,
	`worker_name` text NOT NULL,
	`location` text NOT NULL,
	`job` text NOT NULL,
	`task` text NOT NULL,
	`notes` text NOT NULL,
	`started` text NOT NULL,
	`ended` text,
	`closed_by` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_scaffold_work_one_active` ON `scaffold_work_segments` (`owner`,`worker`) WHERE "scaffold_work_segments"."ended" is null;--> statement-breakpoint
CREATE INDEX `idx_scaffold_work_owner_started` ON `scaffold_work_segments` (`owner`,`started`);--> statement-breakpoint
CREATE INDEX `idx_scaffold_work_worker_started` ON `scaffold_work_segments` (`owner`,`worker`,`started`);