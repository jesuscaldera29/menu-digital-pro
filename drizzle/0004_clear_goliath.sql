CREATE TABLE `table_alerts` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`table_number` text NOT NULL,
	`type` text DEFAULT 'call_waiter' NOT NULL,
	`payment_note` text DEFAULT '',
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`attended_at` text,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_table_alerts_tenant_status` ON `table_alerts` (`tenant_id`,`status`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_tenants` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`custom_domain` text,
	`name` text NOT NULL,
	`tagline` text DEFAULT '',
	`logo_url` text DEFAULT '',
	`banner_url` text DEFAULT '',
	`whatsapp_number` text DEFAULT '' NOT NULL,
	`currency` text DEFAULT 'COP' NOT NULL,
	`timezone` text DEFAULT 'America/Bogota' NOT NULL,
	`delivery_fee` integer DEFAULT 0 NOT NULL,
	`free_delivery_from` integer,
	`min_order_amount` integer DEFAULT 0 NOT NULL,
	`business_hours_json` text DEFAULT '{"isManuallyClosed":false,"days":{"mon":{"open":"08:00","close":"22:00","closed":false},"tue":{"open":"08:00","close":"22:00","closed":false},"wed":{"open":"08:00","close":"22:00","closed":false},"thu":{"open":"08:00","close":"22:00","closed":false},"fri":{"open":"08:00","close":"23:00","closed":false},"sat":{"open":"09:00","close":"23:00","closed":false},"sun":{"open":"09:00","close":"21:00","closed":false}}}' NOT NULL,
	`payment_methods_json` text DEFAULT '[{"id":"cash","label":"Efectivo","type":"cash","details":"Pago al recibir","active":true},{"id":"transfer","label":"Transferencia / Nequi / Daviplata","type":"transfer","details":"Solicitar datos bancarios por WhatsApp","active":true}]' NOT NULL,
	`theme_color` text DEFAULT '#ea580c' NOT NULL,
	`table_count` integer DEFAULT 10 NOT NULL,
	`features_json` text DEFAULT '{"whatsappOrders":true,"liveTracking":true,"tableQr":true,"kds":true,"waiter":true,"driver":true,"cashier":true,"welcomeHub":true}' NOT NULL,
	`welcome_config_json` text DEFAULT '{"mode":"table_only","subtitle":"Elige una opción para comenzar","showMenuBtn":true,"showCallWaiter":true,"showRequestBill":true,"showWifi":true,"wifiName":"","wifiPassword":"","showGoogleReview":true,"googleReviewUrl":"","showSocials":true,"instagramUrl":"","tiktokUrl":"","facebookUrl":"","showWhatsapp":true,"showLocation":true,"mapsLocationUrl":"","showPromos":true}' NOT NULL,
	`plan` text DEFAULT 'pro' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_tenants`("id", "slug", "custom_domain", "name", "tagline", "logo_url", "banner_url", "whatsapp_number", "currency", "timezone", "delivery_fee", "free_delivery_from", "min_order_amount", "business_hours_json", "payment_methods_json", "theme_color", "table_count", "features_json", "welcome_config_json", "plan", "is_active", "created_at", "updated_at") SELECT "id", "slug", "custom_domain", "name", "tagline", "logo_url", "banner_url", "whatsapp_number", "currency", "timezone", "delivery_fee", "free_delivery_from", "min_order_amount", "business_hours_json", "payment_methods_json", "theme_color", "table_count", "features_json", "welcome_config_json", "plan", "is_active", "created_at", "updated_at" FROM `tenants`;--> statement-breakpoint
DROP TABLE `tenants`;--> statement-breakpoint
ALTER TABLE `__new_tenants` RENAME TO `tenants`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `tenants_slug_unique` ON `tenants` (`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `tenants_custom_domain_unique` ON `tenants` (`custom_domain`);--> statement-breakpoint
CREATE INDEX `idx_tenants_custom_domain` ON `tenants` (`custom_domain`);