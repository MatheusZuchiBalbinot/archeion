ALTER TABLE "users" ADD COLUMN "item_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_item_count_not_negative" CHECK ("users"."item_count" >= 0);--> statement-breakpoint
-- Written by hand: accounts created before this migration start with their real item count.
UPDATE "users" SET "item_count" = (SELECT count(*) FROM "nodes" WHERE "nodes"."owner_id" = "users"."id" AND "nodes"."parent_id" IS NOT NULL);
