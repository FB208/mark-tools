CREATE TABLE `bwg_servers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`name` varchar(64) NOT NULL,
	`veid` varchar(32) NOT NULL,
	`api_key` varchar(255) NOT NULL,
	`total_bytes` bigint,
	`used_bytes` bigint,
	`next_reset_ts` bigint,
	`notified_threshold` int NOT NULL DEFAULT 0,
	`last_synced_at` timestamp,
	`last_error` varchar(255),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `bwg_servers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `bwg_servers` ADD CONSTRAINT `bwg_servers_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;