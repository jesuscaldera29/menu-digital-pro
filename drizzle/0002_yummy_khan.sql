ALTER TABLE `categories` ADD `icon` text DEFAULT '🍽️';--> statement-breakpoint
ALTER TABLE `orders` ADD `table_number` text;--> statement-breakpoint
ALTER TABLE `orders` ADD `payment_status` text DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` ADD `paid_amount` integer;--> statement-breakpoint
ALTER TABLE `orders` ADD `paid_at` text;--> statement-breakpoint
ALTER TABLE `products` ADD `icon` text DEFAULT '🍽️';--> statement-breakpoint
ALTER TABLE `tenants` ADD `table_count` integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE `tenants` ADD `features_json` text DEFAULT '{"whatsappOrders":true,"liveTracking":true,"tableQr":true,"kds":true,"waiter":true,"driver":true,"cashier":true}' NOT NULL;