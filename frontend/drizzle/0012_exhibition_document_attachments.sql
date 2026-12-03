CREATE TABLE "exhibition_operation_attachments" (
	"site_id" text NOT NULL,
	"id" text NOT NULL,
	"revision" integer NOT NULL,
	"media_type" text NOT NULL,
	"sha256" text NOT NULL,
	"bytes" "bytea" NOT NULL,
	CONSTRAINT "exhibition_operation_attachments_site_id_id_pk" PRIMARY KEY("site_id","id"),
	CONSTRAINT "operation_attachment_size" CHECK (octet_length("exhibition_operation_attachments"."bytes") BETWEEN 1 AND 2097152),
	CONSTRAINT "operation_attachment_type" CHECK ("exhibition_operation_attachments"."media_type" IN ('application/pdf','image/jpeg','image/png'))
);
--> statement-breakpoint
ALTER TABLE "exhibition_operation_attachments" ADD CONSTRAINT "operation_attachment_event_fk" FOREIGN KEY ("site_id","revision") REFERENCES "public"."exhibition_operation_events"("site_id","revision") ON DELETE no action ON UPDATE no action;