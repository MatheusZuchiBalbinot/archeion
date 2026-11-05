CREATE TABLE "file_field_failures" (
	"node_id" uuid PRIMARY KEY NOT NULL,
	"storage_key" uuid NOT NULL,
	"failed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "file_field_failures" ADD CONSTRAINT "file_field_failures_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;