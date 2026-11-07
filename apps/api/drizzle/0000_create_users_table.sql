CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"oidc_subject" text,
	"email" text,
	"deleted_at" timestamp with time zone,
	"item_count" integer DEFAULT 0 NOT NULL,
	"used_bytes" bigint DEFAULT 0 NOT NULL,
	"reserved_bytes" bigint DEFAULT 0 NOT NULL,
	"notifications_seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_oidc_subject_unique" UNIQUE("oidc_subject"),
	CONSTRAINT "users_item_count_not_negative" CHECK ("users"."item_count" >= 0),
	CONSTRAINT "users_bytes_not_negative" CHECK ("users"."used_bytes" >= 0 and "users"."reserved_bytes" >= 0)
);
