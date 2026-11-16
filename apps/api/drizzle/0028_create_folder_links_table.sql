ALTER TYPE "public"."audit_action" ADD VALUE 'folder_link_created' BEFORE 'account_deleted';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'folder_link_revoked' BEFORE 'account_deleted';--> statement-breakpoint
CREATE TABLE "folder_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"owner_id" uuid NOT NULL,
	"folder_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"password_hash" text,
	"access_count" integer DEFAULT 0 NOT NULL,
	"last_accessed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "folder_links_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "folder_links" ADD CONSTRAINT "folder_links_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "folder_links" ADD CONSTRAINT "folder_links_folder_id_owner_fk" FOREIGN KEY ("owner_id","folder_id") REFERENCES "public"."nodes"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "folder_links_folder_idx" ON "folder_links" USING btree ("folder_id");