CREATE TABLE "exhibition_operation_consignment_tokens" (
	"site_id" text NOT NULL,
	"consignment_id" text NOT NULL,
	"token" text NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "exhibition_operation_consignment_tokens_site_id_consignment_id_pk" PRIMARY KEY("site_id","consignment_id"),
	CONSTRAINT "exhibition_operation_consignment_tokens_token_unique" UNIQUE("token"),
	CONSTRAINT "operation_consignment_token_format" CHECK ("exhibition_operation_consignment_tokens"."token" ~ '^[A-Za-z0-9_-]{43}$')
);
--> statement-breakpoint
ALTER TABLE "exhibition_operation_consignment_tokens" ADD CONSTRAINT "exhibition_operation_consignment_tokens_site_id_exhibition_operation_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."exhibition_operation_sites"("id") ON DELETE no action ON UPDATE no action;