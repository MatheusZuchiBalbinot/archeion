ALTER TABLE "collection_items" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "collections" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "collections" ADD COLUMN "cover_node_id" uuid;--> statement-breakpoint
ALTER TABLE "collections" ADD CONSTRAINT "collections_cover_node_id_nodes_id_fk" FOREIGN KEY ("cover_node_id") REFERENCES "public"."nodes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "collection_items_order_idx" ON "collection_items" USING btree ("collection_id","position");--> statement-breakpoint
ALTER TABLE "collections" ADD CONSTRAINT "collections_description_length" CHECK ("collections"."description" is null or length("collections"."description") between 1 and 500);--> statement-breakpoint
-- The items already gathered keep the order they were shown in: folders first, then by name.
UPDATE "collection_items" AS ci SET "position" = ordered.position
FROM (
	SELECT ci2."collection_id", ci2."node_id", row_number() OVER (PARTITION BY ci2."collection_id" ORDER BY n."kind_order", n."name_key", n."id") AS position
	FROM "collection_items" ci2 JOIN "nodes" n ON n."id" = ci2."node_id"
) AS ordered
WHERE ci."collection_id" = ordered."collection_id" AND ci."node_id" = ordered."node_id";
