CREATE TABLE "exhibition_operation_assignments" (
	"site_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "exhibition_operation_assignments_user_id_site_id_role_pk" PRIMARY KEY("user_id","site_id","role"),
	CONSTRAINT "exhibition_operation_role" CHECK ("exhibition_operation_assignments"."role" in ('farmer', 'supervisor', 'warehouse', 'processor', 'compliance', 'dispatch', 'auditor'))
);
--> statement-breakpoint
CREATE TABLE "exhibition_operation_events" (
	"site_id" text NOT NULL,
	"revision" integer NOT NULL,
	"command_id" text NOT NULL,
	"actor_id" text,
	"command" jsonb NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exhibition_operation_events_site_id_revision_pk" PRIMARY KEY("site_id","revision"),
	CONSTRAINT "exhibition_operation_command_per_site" UNIQUE("site_id","command_id"),
	CONSTRAINT "exhibition_operation_event_revision" CHECK ("exhibition_operation_events"."revision" > 0)
);
--> statement-breakpoint
CREATE TABLE "exhibition_operation_sites" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"snapshot" jsonb NOT NULL,
	CONSTRAINT "exhibition_operation_site_revision" CHECK ("exhibition_operation_sites"."revision" >= 0)
);
--> statement-breakpoint
ALTER TABLE "exhibition_operation_assignments" ADD CONSTRAINT "exhibition_operation_assignments_site_id_exhibition_operation_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."exhibition_operation_sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exhibition_operation_assignments" ADD CONSTRAINT "exhibition_operation_assignments_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exhibition_operation_events" ADD CONSTRAINT "exhibition_operation_events_site_id_exhibition_operation_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."exhibition_operation_sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exhibition_operation_events" ADD CONSTRAINT "exhibition_operation_events_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;