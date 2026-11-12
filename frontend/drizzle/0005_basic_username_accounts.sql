ALTER TABLE "user" ADD COLUMN "username" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "display_username" text;--> statement-breakpoint
CREATE UNIQUE INDEX "user_username_normalized_unique" ON "user" USING btree (lower("username"));--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_username_format" CHECK ("user"."username" IS NULL OR "user"."username" ~ '^[a-z0-9_]{3,30}$');