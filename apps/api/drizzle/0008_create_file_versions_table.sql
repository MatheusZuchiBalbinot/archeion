CREATE TABLE "file_versions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"owner_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"storage_key" uuid NOT NULL,
	"size_bytes" bigint NOT NULL,
	"content_type" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"replaced_by_upload_id" uuid,
	"text" text,
	CONSTRAINT "file_versions_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "file_versions_replaced_by_upload_id_unique" UNIQUE("replaced_by_upload_id")
);--> statement-breakpoint
ALTER TABLE "file_versions" ADD CONSTRAINT "file_versions_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_versions" ADD CONSTRAINT "file_versions_file_id_owner_fk" FOREIGN KEY ("owner_id","file_id") REFERENCES "public"."nodes"("owner_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "file_versions_file_idx" ON "file_versions" USING btree ("file_id","id");
