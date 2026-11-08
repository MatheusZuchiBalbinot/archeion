CREATE TABLE "copy_jobs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"owner_id" uuid NOT NULL,
	"status" text DEFAULT 'copying' NOT NULL,
	"total_files" integer NOT NULL,
	"copied_files" integer DEFAULT 0 NOT NULL,
	"failed_files" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "copy_jobs_status" CHECK ("copy_jobs"."status" in ('copying', 'done')),
	CONSTRAINT "copy_jobs_counts" CHECK ("copy_jobs"."copied_files" + "copy_jobs"."failed_files" <= "copy_jobs"."total_files")
);
--> statement-breakpoint
ALTER TABLE "copy_jobs" ADD CONSTRAINT "copy_jobs_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "copy_jobs_owner_idx" ON "copy_jobs" USING btree ("owner_id");