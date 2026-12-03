CREATE TABLE "exhibition_operation_rule_sets" (
	"version" text PRIMARY KEY NOT NULL,
	"rules" jsonb NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"retired_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "exhibition_operation_trace_tokens" (
	"site_id" text NOT NULL,
	"package_serial" text NOT NULL,
	"token" text NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "exhibition_operation_trace_tokens_site_id_package_serial_pk" PRIMARY KEY("site_id","package_serial"),
	CONSTRAINT "exhibition_operation_trace_tokens_token_unique" UNIQUE("token"),
	CONSTRAINT "exhibition_operation_trace_token_format" CHECK ("exhibition_operation_trace_tokens"."token" ~ '^[A-Za-z0-9_-]{43}$')
);
--> statement-breakpoint
ALTER TABLE "exhibition_operation_trace_tokens" ADD CONSTRAINT "exhibition_operation_trace_tokens_site_id_exhibition_operation_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."exhibition_operation_sites"("id") ON DELETE no action ON UPDATE no action;