ALTER TYPE "public"."node_event_kind" ADD VALUE 'rewound';--> statement-breakpoint
ALTER TABLE "node_events" ADD COLUMN "rewound_to" timestamp with time zone;