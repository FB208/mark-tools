CREATE TABLE `point_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`delta` int NOT NULL,
	`balance_after` int NOT NULL,
	`service_key` varchar(64),
	`remark` varchar(200),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `point_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `service_costs` (
	`service_key` varchar(64) NOT NULL,
	`name` varchar(64) NOT NULL,
	`billing_type` enum('per_call','ai_token') NOT NULL,
	`pricing` json NOT NULL,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `service_costs_service_key` PRIMARY KEY(`service_key`)
);
--> statement-breakpoint
ALTER TABLE `users` ADD `points` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `point_logs` ADD CONSTRAINT `point_logs_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;