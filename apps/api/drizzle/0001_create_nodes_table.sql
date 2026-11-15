-- word_similarity, for the search's names close to what was typed (a typo, a missing accent). Written by
-- hand: the schema in TypeScript has no word for an extension.
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
-- unaccent, for a search where accents do not count. A generated column needs an immutable function,
-- and unaccent() is only stable (its dictionary could change): the wrapper names the dictionary, as
-- the extension's documentation advises. Written by hand, like the extension.
CREATE EXTENSION IF NOT EXISTS unaccent;--> statement-breakpoint
-- btree_gin, for the owner's column at the head of the name search's trigram index. Written by hand,
-- like the other extensions.
CREATE EXTENSION IF NOT EXISTS btree_gin;--> statement-breakpoint
CREATE FUNCTION archeion_unaccent(text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT AS $$ SELECT public.unaccent('public.unaccent', $1) $$;--> statement-breakpoint
CREATE TYPE "public"."file_status" AS ENUM('pending', 'ready');--> statement-breakpoint
CREATE TYPE "public"."node_kind" AS ENUM('folder', 'file');--> statement-breakpoint
CREATE TABLE "nodes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"owner_id" uuid NOT NULL,
	"parent_id" uuid,
	"kind" "node_kind" NOT NULL,
	"name" text NOT NULL,
	"name_key" text GENERATED ALWAYS AS (lower(name)) STORED NOT NULL,
	"search_key" text GENERATED ALWAYS AS (archeion_unaccent(lower(name))) STORED NOT NULL,
	"kind_order" smallint GENERATED ALWAYS AS (case when kind = 'folder' then 0 else 1 end) STORED NOT NULL,
	"size_bytes" bigint,
	"content_type" text,
	"storage_key" uuid,
	"content_read_key" uuid,
	"status" "file_status",
	"upload_expires_at" timestamp with time zone,
	"replaces_id" uuid,
	"upload_link_id" uuid,
	"deleted_at" timestamp with time zone,
	"deleted_batch_id" uuid,
	"starred_at" timestamp with time zone,
	"color" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "nodes_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "nodes_owner_id_id_key" UNIQUE("owner_id","id"),
	CONSTRAINT "nodes_file_fields" CHECK (("nodes"."kind" = 'folder') = ("nodes"."storage_key" is null) and ("nodes"."storage_key" is null) = ("nodes"."size_bytes" is null) and ("nodes"."storage_key" is null) = ("nodes"."status" is null)),
	CONSTRAINT "nodes_ready_file_has_type" CHECK ("nodes"."status" is distinct from 'ready' or "nodes"."content_type" is not null),
	CONSTRAINT "nodes_only_uploads_replace" CHECK ("nodes"."replaces_id" is null or "nodes"."status" = 'pending'),
	CONSTRAINT "nodes_folder_color" CHECK ("nodes"."color" is null or ("nodes"."kind" = 'folder' and "nodes"."color" in ('red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink'))),
	CONSTRAINT "nodes_root_has_empty_name" CHECK (("nodes"."parent_id" is null) = ("nodes"."name" = ''))
);--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_parent_same_owner_fk" FOREIGN KEY ("owner_id","parent_id") REFERENCES "public"."nodes"("owner_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "nodes_listing_idx" ON "nodes" USING btree ("parent_id","kind_order","name_key","id");--> statement-breakpoint
CREATE INDEX "nodes_owner_search_key_trgm_idx" ON "nodes" USING gin ("owner_id","search_key" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "nodes_one_root_per_owner" ON "nodes" USING btree ("owner_id") WHERE "nodes"."parent_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "nodes_unique_name_in_parent" ON "nodes" USING btree ("parent_id","name_key") WHERE "nodes"."deleted_at" is null and "nodes"."replaces_id" is null;--> statement-breakpoint
CREATE INDEX "nodes_deleted_batch_idx" ON "nodes" USING btree ("deleted_batch_id");--> statement-breakpoint
CREATE INDEX "nodes_owner_id_idx" ON "nodes" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "nodes_owner_starred_idx" ON "nodes" USING btree ("owner_id","starred_at","id") WHERE "nodes"."starred_at" is not null;--> statement-breakpoint
CREATE INDEX "nodes_owner_updated_idx" ON "nodes" USING btree ("owner_id","updated_at","id");--> statement-breakpoint
CREATE INDEX "nodes_owner_size_idx" ON "nodes" USING btree ("owner_id","size_bytes" DESC NULLS FIRST,"name_key","id") WHERE "nodes"."kind" = 'file' and "nodes"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "nodes_owner_type_size_idx" ON "nodes" USING btree ("owner_id","content_type","size_bytes") WHERE "nodes"."kind" = 'file' and "nodes"."status" = 'ready' and "nodes"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "nodes_unread_files_idx" ON "nodes" USING btree ("updated_at","id") WHERE "nodes"."kind" = 'file' and "nodes"."status" = 'ready' and "nodes"."deleted_at" is null and "nodes"."content_read_key" is distinct from "nodes"."storage_key";
