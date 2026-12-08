CREATE TYPE "public"."domain_event_type" AS ENUM('folder_created', 'item_renamed', 'items_moved', 'items_trashed', 'items_restored', 'items_deleted', 'file_uploaded', 'item_copied', 'copy_progressed', 'copy_finished', 'file_version_restored', 'folder_rewound', 'rewind_failed', 'share_link_created', 'share_link_revoked', 'account_link_created', 'sign_up_address_taken', 'email_change_address_taken', 'email_changed', 'password_changed');--> statement-breakpoint
CREATE TABLE "domain_events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"owner_id" uuid NOT NULL,
	"type" "domain_event_type" NOT NULL,
	"payload" jsonb NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "domain_events" ADD CONSTRAINT "domain_events_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "domain_events_owner_idx" ON "domain_events" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "domain_events_occurred_idx" ON "domain_events" USING btree ("occurred_at");