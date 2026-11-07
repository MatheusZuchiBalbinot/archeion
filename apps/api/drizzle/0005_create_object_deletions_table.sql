CREATE TABLE "object_deletions" (
	"storage_key" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"queued_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "object_deletions" ADD CONSTRAINT "object_deletions_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "object_deletions_owner_idx" ON "object_deletions" USING btree ("owner_id");
