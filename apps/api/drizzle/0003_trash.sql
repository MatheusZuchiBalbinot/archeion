ALTER TYPE "public"."audit_action" ADD VALUE 'trash_emptied';--> statement-breakpoint
CREATE TABLE "object_deletions" (
	"storage_key" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"queued_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trash_batches" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"root_node_id" uuid NOT NULL,
	"trashed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "nodes_unique_name_in_parent";--> statement-breakpoint
ALTER TABLE "nodes" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "nodes" ADD COLUMN "deleted_batch_id" uuid;--> statement-breakpoint
ALTER TABLE "object_deletions" ADD CONSTRAINT "object_deletions_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trash_batches" ADD CONSTRAINT "trash_batches_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trash_batches" ADD CONSTRAINT "trash_batches_root_node_id_nodes_id_fk" FOREIGN KEY ("root_node_id") REFERENCES "public"."nodes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "object_deletions_owner_idx" ON "object_deletions" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "trash_batches_listing_idx" ON "trash_batches" USING btree ("owner_id","trashed_at","id");--> statement-breakpoint
CREATE INDEX "nodes_deleted_batch_idx" ON "nodes" USING btree ("deleted_batch_id");--> statement-breakpoint
CREATE UNIQUE INDEX "nodes_unique_name_in_parent" ON "nodes" USING btree ("parent_id","name_key") WHERE "nodes"."deleted_at" is null;