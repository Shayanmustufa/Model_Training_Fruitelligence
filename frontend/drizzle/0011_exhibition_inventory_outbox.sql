CREATE TABLE "exhibition_operation_inventory_outbox" (
	"site_id" text NOT NULL,
	"revision" integer NOT NULL,
	"envelope" jsonb NOT NULL,
	"acknowledged_at" timestamp with time zone,
	"receipt" text,
	CONSTRAINT "exhibition_operation_inventory_outbox_site_id_revision_pk" PRIMARY KEY("site_id","revision"),
	CONSTRAINT "operation_inventory_outbox_ack" CHECK (("exhibition_operation_inventory_outbox"."acknowledged_at" is null) = ("exhibition_operation_inventory_outbox"."receipt" is null))
);
--> statement-breakpoint
ALTER TABLE "exhibition_operation_inventory_outbox" ADD CONSTRAINT "operation_inventory_outbox_event_fk" FOREIGN KEY ("site_id","revision") REFERENCES "public"."exhibition_operation_events"("site_id","revision") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "operation_inventory_outbox_pending_idx" ON "exhibition_operation_inventory_outbox" USING btree ("site_id","revision") WHERE "exhibition_operation_inventory_outbox"."acknowledged_at" is null;