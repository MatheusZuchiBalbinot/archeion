-- The search's language: Portuguese stems ("contratos" finds "contrato"), with accents dropped first
-- ("caucao" finds "caução"), by the unaccent dictionary of create_nodes_table. Written by hand: the
-- schema in TypeScript has no word for a text search configuration.
CREATE TEXT SEARCH CONFIGURATION archeion_search (COPY = portuguese);--> statement-breakpoint
ALTER TEXT SEARCH CONFIGURATION archeion_search ALTER MAPPING FOR hword, hword_part, word WITH unaccent, portuguese_stem;--> statement-breakpoint
CREATE TYPE "public"."content_status" AS ENUM('ready', 'unreadable', 'failed');--> statement-breakpoint
CREATE TABLE "file_contents" (
	"node_id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"storage_key" uuid NOT NULL,
	"status" "content_status" NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"search" "tsvector" GENERATED ALWAYS AS (to_tsvector('archeion_search', text)) STORED NOT NULL,
	"failed_reads" smallint DEFAULT 0 NOT NULL,
	"taken_at" timestamp with time zone,
	"sha256" text,
	"indexed_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "file_contents" ADD CONSTRAINT "file_contents_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_contents" ADD CONSTRAINT "file_contents_node_id_owner_fk" FOREIGN KEY ("owner_id","node_id") REFERENCES "public"."nodes"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "file_contents_search_idx" ON "file_contents" USING gin ("search");--> statement-breakpoint
CREATE INDEX "file_contents_owner_idx" ON "file_contents" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "file_contents_failed_idx" ON "file_contents" USING btree ("indexed_at") WHERE "file_contents"."status" = 'failed';
