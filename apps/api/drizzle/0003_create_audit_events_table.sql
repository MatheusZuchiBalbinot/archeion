CREATE TYPE "public"."audit_action" AS ENUM('sign_in', 'sign_out', 'sign_out_everywhere', 'trash_emptied', 'trash_items_deleted', 'share_link_created', 'share_link_revoked', 'share_link_extended', 'upload_link_created', 'upload_link_revoked', 'album_link_created', 'album_link_revoked', 'folder_link_created', 'folder_link_revoked', 'account_deleted', 'session_ended', 'sign_in_failed', 'account_created', 'password_changed', 'password_reset', 'email_changed');--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"actor_id" uuid,
	"action" "audit_action" NOT NULL,
	"request_id" text NOT NULL,
	"client_network" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_events_actor_id_idx" ON "audit_events" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "audit_events_action_occurred_idx" ON "audit_events" USING btree ("action","occurred_at");
