CREATE TABLE "node_notes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"owner_id" uuid NOT NULL,
	"node_id" uuid NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "node_notes_text_length" CHECK (length("node_notes"."text") between 1 and 2000)
);--> statement-breakpoint
ALTER TABLE "node_notes" ADD CONSTRAINT "node_notes_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "node_notes" ADD CONSTRAINT "node_notes_node_id_owner_fk" FOREIGN KEY ("owner_id","node_id") REFERENCES "public"."nodes"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "node_notes_node_idx" ON "node_notes" USING btree ("node_id","created_at");
