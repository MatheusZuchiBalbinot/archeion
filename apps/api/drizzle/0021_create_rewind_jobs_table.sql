CREATE TABLE "rewind_jobs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"owner_id" uuid NOT NULL,
	"folder_id" uuid NOT NULL,
	"rewind_to" timestamp with time zone NOT NULL,
	"item_ids" jsonb NOT NULL,
	"request_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"result" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"last_error" text,
	CONSTRAINT "rewind_jobs_status" CHECK ("rewind_jobs"."status" in ('pending', 'running', 'done', 'failed'))
);--> statement-breakpoint
ALTER TABLE "rewind_jobs" ADD CONSTRAINT "rewind_jobs_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rewind_jobs_owner_idx" ON "rewind_jobs" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "rewind_jobs_pending_idx" ON "rewind_jobs" USING btree ("status","available_at");--> statement-breakpoint
CREATE UNIQUE INDEX "rewind_jobs_one_active_per_owner" ON "rewind_jobs" USING btree ("owner_id") WHERE "rewind_jobs"."status" in ('pending', 'running');
