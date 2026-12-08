CREATE TABLE "copy_job_items" (
	"node_id" uuid PRIMARY KEY NOT NULL,
	"job_id" uuid NOT NULL,
	"source_storage_key" uuid NOT NULL,
	"content_type" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"last_error" text
);
--> statement-breakpoint
ALTER TABLE "copy_job_items" ADD CONSTRAINT "copy_job_items_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "copy_job_items" ADD CONSTRAINT "copy_job_items_job_id_copy_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."copy_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "copy_job_items_job_idx" ON "copy_job_items" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "copy_job_items_available_idx" ON "copy_job_items" USING btree ("available_at");