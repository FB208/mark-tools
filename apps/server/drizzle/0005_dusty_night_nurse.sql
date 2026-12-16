CREATE TABLE `ai_models` (
	`model` varchar(100) NOT NULL,
	`name` varchar(64) NOT NULL,
	`pricing` json NOT NULL,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `ai_models_model` PRIMARY KEY(`model`)
);
--> statement-breakpoint
ALTER TABLE `service_costs` ADD `price_multiplier` decimal(8,2) DEFAULT '1.00' NOT NULL;