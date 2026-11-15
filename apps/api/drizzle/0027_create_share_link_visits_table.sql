CREATE TABLE "share_link_visits" (
	"share_link_id" uuid NOT NULL,
	"visit_hash" text NOT NULL,
	"counted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "share_link_visits_share_link_id_visit_hash_pk" PRIMARY KEY("share_link_id","visit_hash")
);
--> statement-breakpoint
ALTER TABLE "share_link_visits" ADD CONSTRAINT "share_link_visits_share_link_id_share_links_id_fk" FOREIGN KEY ("share_link_id") REFERENCES "public"."share_links"("id") ON DELETE cascade ON UPDATE no action;