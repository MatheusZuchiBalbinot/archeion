CREATE INDEX "collections_cover_idx" ON "collections" USING btree ("cover_node_id");--> statement-breakpoint
CREATE INDEX "node_events_folder_idx" ON "node_events" USING btree ("folder_id");--> statement-breakpoint
CREATE INDEX "nodes_readable_files_idx" ON "nodes" USING btree ("updated_at","id") WHERE "nodes"."kind" = 'file' and "nodes"."status" = 'ready' and "nodes"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "trash_batches_root_idx" ON "trash_batches" USING btree ("root_node_id");--> statement-breakpoint
CREATE INDEX "upload_rules_destination_idx" ON "upload_rules" USING btree ("destination_id");