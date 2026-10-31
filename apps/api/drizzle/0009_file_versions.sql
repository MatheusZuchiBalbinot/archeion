ALTER TYPE "public"."node_event_kind" ADD VALUE 'updated';--> statement-breakpoint
CREATE TABLE "file_versions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"owner_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"storage_key" uuid NOT NULL,
	"size_bytes" bigint NOT NULL,
	"content_type" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"replaced_by_upload_id" uuid,
	CONSTRAINT "file_versions_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "file_versions_replaced_by_upload_id_unique" UNIQUE("replaced_by_upload_id")
);
--> statement-breakpoint
DROP INDEX "nodes_unique_name_in_parent";--> statement-breakpoint
ALTER TABLE "nodes" ADD COLUMN "replaces_id" uuid;--> statement-breakpoint
ALTER TABLE "file_versions" ADD CONSTRAINT "file_versions_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_versions" ADD CONSTRAINT "file_versions_file_id_nodes_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."nodes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "file_versions_file_idx" ON "file_versions" USING btree ("file_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "nodes_unique_name_in_parent" ON "nodes" USING btree ("parent_id","name_key") WHERE "nodes"."deleted_at" is null and "nodes"."replaces_id" is null;--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_only_uploads_replace" CHECK ("nodes"."replaces_id" is null or "nodes"."status" = 'pending');