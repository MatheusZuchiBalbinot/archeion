CREATE TABLE "album_openings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"album_link_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "album_openings" ADD CONSTRAINT "album_openings_album_link_id_album_links_id_fk" FOREIGN KEY ("album_link_id") REFERENCES "public"."album_links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "album_openings" ADD CONSTRAINT "album_openings_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "album_openings_owner_idx" ON "album_openings" USING btree ("owner_id","opened_at");--> statement-breakpoint
CREATE INDEX "album_openings_link_idx" ON "album_openings" USING btree ("album_link_id");--> statement-breakpoint
CREATE INDEX "album_openings_opened_idx" ON "album_openings" USING btree ("opened_at");