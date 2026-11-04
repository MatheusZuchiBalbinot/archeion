ALTER TYPE "public"."audit_action" ADD VALUE 'account_deleted';--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "deleted_at" timestamp with time zone;