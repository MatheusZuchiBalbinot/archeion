CREATE TABLE "trash_batches" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"root_node_id" uuid NOT NULL,
	"trashed_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "trash_batches" ADD CONSTRAINT "trash_batches_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trash_batches" ADD CONSTRAINT "trash_batches_root_node_id_owner_fk" FOREIGN KEY ("owner_id","root_node_id") REFERENCES "public"."nodes"("owner_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "trash_batches_listing_idx" ON "trash_batches" USING btree ("owner_id","trashed_at","id");--> statement-breakpoint
CREATE INDEX "trash_batches_root_idx" ON "trash_batches" USING btree ("root_node_id");
