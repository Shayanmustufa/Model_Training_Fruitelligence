CREATE TABLE "geofencing_preview_workspaces" (
	"id" text PRIMARY KEY NOT NULL,
	"revision" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	CONSTRAINT "geofencing_preview_workspace_id" CHECK ("geofencing_preview_workspaces"."id" = 'preview'),
	CONSTRAINT "geofencing_preview_workspace_revision" CHECK ("geofencing_preview_workspaces"."revision" >= 0 and ("geofencing_preview_workspaces"."snapshot"->>'revision')::integer is not distinct from "geofencing_preview_workspaces"."revision")
);
