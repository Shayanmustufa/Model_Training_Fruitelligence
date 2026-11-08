ALTER TABLE "session" ADD COLUMN "admin_mfa_verified_at" timestamp;--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "admin_last_seen_at" timestamp;