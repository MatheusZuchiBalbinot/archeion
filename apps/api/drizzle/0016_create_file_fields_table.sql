CREATE TABLE "file_fields" (
	"node_id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"storage_key" uuid NOT NULL,
	"document_kind" text NOT NULL,
	"amount_cents" bigint,
	"currency" text,
	"document_date" date,
	"due_date" date,
	"counterparty" text,
	"extracted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "file_fields_document_kind" CHECK ("file_fields"."document_kind" in ('invoice', 'receipt', 'bill', 'contract', 'statement', 'other')),
	CONSTRAINT "file_fields_amount_not_negative" CHECK ("file_fields"."amount_cents" is null or "file_fields"."amount_cents" >= 0),
	CONSTRAINT "file_fields_currency" CHECK ("file_fields"."currency" is null or "file_fields"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "file_fields_counterparty_length" CHECK ("file_fields"."counterparty" is null or length("file_fields"."counterparty") <= 200)
);--> statement-breakpoint
ALTER TABLE "file_fields" ADD CONSTRAINT "file_fields_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_fields" ADD CONSTRAINT "file_fields_node_id_owner_fk" FOREIGN KEY ("owner_id","node_id") REFERENCES "public"."nodes"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "file_fields_owner_date_idx" ON "file_fields" USING btree ("owner_id","document_date");--> statement-breakpoint
CREATE INDEX "file_fields_owner_amount_idx" ON "file_fields" USING btree ("owner_id","amount_cents");
