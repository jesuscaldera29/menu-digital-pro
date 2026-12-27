CREATE TABLE `prospects` (
  `id` text PRIMARY KEY NOT NULL,
  `business_name` text NOT NULL,
  `category` text DEFAULT 'Comidas rápidas' NOT NULL,
  `city` text DEFAULT 'Montería' NOT NULL,
  `address` text DEFAULT '',
  `phone` text DEFAULT '',
  `whatsapp_status` text DEFAULT 'no_visible' NOT NULL,
  `email` text DEFAULT '',
  `website` text DEFAULT '',
  `instagram_url` text DEFAULT '',
  `facebook_url` text DEFAULT '',
  `contact_url` text DEFAULT '',
  `source_url` text DEFAULT '' NOT NULL,
  `menu_url` text DEFAULT '',
  `opportunity` text DEFAULT '',
  `status` text DEFAULT 'nuevo' NOT NULL,
  `draft_subject` text DEFAULT '',
  `draft_body` text DEFAULT '',
  `approved_at` text,
  `contacted_at` text,
  `do_not_contact` integer DEFAULT false NOT NULL,
  `created_at` text DEFAULT (datetime('now')) NOT NULL,
  `updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_prospects_city_status` ON `prospects` (`city`,`status`);
--> statement-breakpoint
CREATE INDEX `idx_prospects_business` ON `prospects` (`business_name`);
--> statement-breakpoint
CREATE INDEX `idx_prospects_created` ON `prospects` (`created_at`);
--> statement-breakpoint
CREATE TABLE `prospect_activities` (
  `id` text PRIMARY KEY NOT NULL,
  `prospect_id` text NOT NULL,
  `action` text NOT NULL,
  `channel` text DEFAULT '',
  `note` text DEFAULT '',
  `message` text DEFAULT '',
  `created_at` text DEFAULT (datetime('now')) NOT NULL,
  FOREIGN KEY (`prospect_id`) REFERENCES `prospects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_prospect_activities_prospect` ON `prospect_activities` (`prospect_id`,`created_at`);
