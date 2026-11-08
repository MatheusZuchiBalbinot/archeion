CREATE TABLE "upload_rules" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"owner_id" uuid NOT NULL,
	"name_contains" text NOT NULL,
	"file_type" text,
	"destination_id" uuid NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"position" integer NOT NULL,
	"applied_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "upload_rules_file_type" CHECK ("upload_rules"."file_type" is null or "upload_rules"."file_type" in ('image', 'video', 'document', 'spreadsheet', 'presentation', 'archive')),
	CONSTRAINT "upload_rules_name_contains" CHECK (length("upload_rules"."name_contains") between 1 and 100)
);--> statement-breakpoint
ALTER TABLE "upload_rules" ADD CONSTRAINT "upload_rules_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "upload_rules" ADD CONSTRAINT "upload_rules_destination_id_owner_fk" FOREIGN KEY ("owner_id","destination_id") REFERENCES "public"."nodes"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "upload_rules_owner_idx" ON "upload_rules" USING btree ("owner_id","position");--> statement-breakpoint
CREATE INDEX "upload_rules_destination_idx" ON "upload_rules" USING btree ("destination_id");
