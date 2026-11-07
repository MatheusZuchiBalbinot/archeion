CREATE TYPE "public"."node_event_kind" AS ENUM('created', 'renamed', 'moved', 'restored', 'shared', 'updated', 'viewed', 'downloaded', 'link_opened', 'unshared', 'received', 'trashed', 'rewound');--> statement-breakpoint
CREATE TABLE "node_events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"owner_id" uuid NOT NULL,
	"node_id" uuid NOT NULL,
	"kind" "node_event_kind" NOT NULL,
	"name" text,
	"folder_id" uuid,
	"rewound_to" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "node_events" ADD CONSTRAINT "node_events_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "node_events" ADD CONSTRAINT "node_events_folder_id_nodes_id_fk" FOREIGN KEY ("folder_id") REFERENCES "public"."nodes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "node_events" ADD CONSTRAINT "node_events_node_id_owner_fk" FOREIGN KEY ("owner_id","node_id") REFERENCES "public"."nodes"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "node_events_node_idx" ON "node_events" USING btree ("node_id","created_at");--> statement-breakpoint
CREATE INDEX "node_events_owner_idx" ON "node_events" USING btree ("owner_id","created_at","id");--> statement-breakpoint
CREATE INDEX "node_events_created_idx" ON "node_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "node_events_folder_idx" ON "node_events" USING btree ("folder_id");
