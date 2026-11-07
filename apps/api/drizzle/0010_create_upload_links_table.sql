CREATE TABLE "upload_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"owner_id" uuid NOT NULL,
	"folder_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"password_hash" text,
	"max_files" integer NOT NULL,
	"files_received" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "upload_links_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "upload_links_max_files_positive" CHECK ("upload_links"."max_files" > 0),
	CONSTRAINT "upload_links_files_within_limit" CHECK ("upload_links"."files_received" >= 0 and "upload_links"."files_received" <= "upload_links"."max_files")
);--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_upload_link_id_upload_links_id_fk" FOREIGN KEY ("upload_link_id") REFERENCES "public"."upload_links"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "upload_links" ADD CONSTRAINT "upload_links_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "upload_links" ADD CONSTRAINT "upload_links_folder_id_owner_fk" FOREIGN KEY ("owner_id","folder_id") REFERENCES "public"."nodes"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "upload_links_folder_idx" ON "upload_links" USING btree ("folder_id");
