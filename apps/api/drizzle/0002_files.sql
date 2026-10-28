CREATE TYPE "public"."file_status" AS ENUM('pending', 'ready');--> statement-breakpoint
ALTER TYPE "public"."node_kind" ADD VALUE 'file';--> statement-breakpoint
ALTER TABLE "nodes" ADD COLUMN "kind_order" smallint GENERATED ALWAYS AS (case when kind = 'folder' then 0 else 1 end) STORED NOT NULL;--> statement-breakpoint
ALTER TABLE "nodes" ADD COLUMN "size_bytes" bigint;--> statement-breakpoint
ALTER TABLE "nodes" ADD COLUMN "content_type" text;--> statement-breakpoint
ALTER TABLE "nodes" ADD COLUMN "storage_key" uuid;--> statement-breakpoint
ALTER TABLE "nodes" ADD COLUMN "status" "file_status";--> statement-breakpoint
ALTER TABLE "nodes" ADD COLUMN "upload_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "used_bytes" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "reserved_bytes" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "nodes_listing_idx" ON "nodes" USING btree ("parent_id","kind_order","name_key","id");--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_storage_key_unique" UNIQUE("storage_key");--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_file_fields" CHECK (("nodes"."kind" = 'folder') = ("nodes"."storage_key" is null) and ("nodes"."storage_key" is null) = ("nodes"."size_bytes" is null) and ("nodes"."storage_key" is null) = ("nodes"."status" is null));--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_ready_file_has_type" CHECK ("nodes"."status" is distinct from 'ready' or "nodes"."content_type" is not null);--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_bytes_not_negative" CHECK ("users"."used_bytes" >= 0 and "users"."reserved_bytes" >= 0);