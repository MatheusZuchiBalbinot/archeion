ALTER TABLE "nodes" ADD COLUMN "starred_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "nodes_owner_starred_idx" ON "nodes" USING btree ("owner_id","starred_at","id") WHERE "nodes"."starred_at" is not null;--> statement-breakpoint
CREATE INDEX "nodes_owner_updated_idx" ON "nodes" USING btree ("owner_id","updated_at","id");