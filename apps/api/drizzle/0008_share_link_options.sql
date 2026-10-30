ALTER TABLE "share_links" ADD COLUMN "password_hash" text;--> statement-breakpoint
ALTER TABLE "share_links" ADD COLUMN "max_accesses" integer;--> statement-breakpoint
ALTER TABLE "share_links" ADD COLUMN "access_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "share_links" ADD COLUMN "last_accessed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_max_accesses_positive" CHECK ("share_links"."max_accesses" is null or "share_links"."max_accesses" > 0);--> statement-breakpoint
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_access_count_not_negative" CHECK ("share_links"."access_count" >= 0);