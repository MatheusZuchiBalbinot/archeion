CREATE TABLE "failed_password_tries" (
	"key_hash" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"tries" integer NOT NULL,
	CONSTRAINT "failed_password_tries_key_hash_window_start_pk" PRIMARY KEY("key_hash","window_start")
);--> statement-breakpoint
CREATE INDEX "failed_password_tries_window_idx" ON "failed_password_tries" USING btree ("window_start");
