CREATE TABLE "file_summaries" (
	"node_id" uuid NOT NULL,
	"language" text NOT NULL,
	"storage_key" uuid NOT NULL,
	"summary" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "file_summaries_node_id_language_pk" PRIMARY KEY("node_id","language")
);--> statement-breakpoint
ALTER TABLE "file_summaries" ADD CONSTRAINT "file_summaries_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;
