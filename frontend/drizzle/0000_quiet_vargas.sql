CREATE TYPE "public"."capture_mode" AS ENUM('upload', 'camera');--> statement-breakpoint
CREATE TYPE "public"."consent_purpose" AS ENUM('health_history', 'marketing');--> statement-breakpoint
CREATE TYPE "public"."health_answer" AS ENUM('yes', 'no', 'not_sure');--> statement-breakpoint
CREATE TYPE "public"."scan_outcome" AS ENUM('accepted', 'unrecognized');--> statement-breakpoint
CREATE TYPE "public"."subscriber_status" AS ENUM('subscribed', 'unsubscribed');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limit_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "two_factor" (
	"id" text PRIMARY KEY NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL,
	"user_id" text NOT NULL,
	"verified" boolean DEFAULT true,
	"failed_verification_count" integer DEFAULT 0,
	"locked_until" timestamp
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"two_factor_enabled" boolean DEFAULT false,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_accounts" (
	"user_id" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" text,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text,
	"outcome" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_audit_logs_action" CHECK (length(btrim("admin_audit_logs"."action")) > 0),
	CONSTRAINT "admin_audit_logs_target_type" CHECK (length(btrim("admin_audit_logs"."target_type")) > 0),
	CONSTRAINT "admin_audit_logs_outcome" CHECK ("admin_audit_logs"."outcome" IN ('success', 'denied', 'error'))
);
--> statement-breakpoint
CREATE TABLE "app_settings" (
	"singleton" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"require_visitor_login" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	CONSTRAINT "app_settings_singleton_true" CHECK ("app_settings"."singleton" = true)
);
--> statement-breakpoint
CREATE TABLE "consents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visitor_id" uuid NOT NULL,
	"purpose" "consent_purpose" NOT NULL,
	"policy_version" text NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"withdrawn_at" timestamp with time zone,
	CONSTRAINT "consents_policy_version" CHECK (length(btrim("consents"."policy_version")) > 0),
	CONSTRAINT "consents_withdrawal_order" CHECK ("consents"."withdrawn_at" IS NULL OR "consents"."withdrawn_at" >= "consents"."granted_at")
);
--> statement-breakpoint
CREATE TABLE "health_profiles" (
	"visitor_id" uuid PRIMARY KEY NOT NULL,
	"country" text,
	"diabetes" "health_answer",
	"hypertension" "health_answer",
	"anemia" "health_answer",
	"constipation" "health_answer",
	"weight_management" "health_answer",
	"questionnaire_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "health_profiles_questionnaire_version" CHECK (length(btrim("health_profiles"."questionnaire_version")) > 0)
);
--> statement-breakpoint
CREATE TABLE "scans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visitor_id" uuid NOT NULL,
	"visitor_session_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"capture_mode" "capture_mode" NOT NULL,
	"fruit_type" text NOT NULL,
	"variety" text,
	"confidence" double precision,
	"outcome" "scan_outcome" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scans_request_id_unique" UNIQUE("request_id"),
	CONSTRAINT "scans_confidence_range" CHECK ("scans"."confidence" IS NULL OR ("scans"."confidence" >= 0 AND "scans"."confidence" <= 100)),
	CONSTRAINT "scans_fruit_type" CHECK (length(btrim("scans"."fruit_type")) > 0)
);
--> statement-breakpoint
CREATE TABLE "subscribers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"subscribed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" "subscriber_status" DEFAULT 'subscribed' NOT NULL,
	"consent_version" text NOT NULL,
	"source" text NOT NULL,
	CONSTRAINT "subscribers_email_unique" UNIQUE("email"),
	CONSTRAINT "subscribers_normalized_email" CHECK ("subscribers"."email" = lower(btrim("subscribers"."email")) AND "subscribers"."email" ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
	CONSTRAINT "subscribers_consent_version" CHECK (length(btrim("subscribers"."consent_version")) > 0),
	CONSTRAINT "subscribers_source" CHECK (length(btrim("subscribers"."source")) > 0)
);
--> statement-breakpoint
CREATE TABLE "visitor_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visitor_id" uuid NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locale" text DEFAULT 'en' NOT NULL,
	"environment" text NOT NULL,
	CONSTRAINT "visitor_sessions_id_visitor_unique" UNIQUE("id","visitor_id"),
	CONSTRAINT "visitor_sessions_seen_order" CHECK ("visitor_sessions"."last_seen_at" >= "visitor_sessions"."started_at"),
	CONSTRAINT "visitor_sessions_environment" CHECK ("visitor_sessions"."environment" IN ('development', 'preview', 'production')),
	CONSTRAINT "visitor_sessions_locale" CHECK ("visitor_sessions"."locale" IN ('en', 'ur', 'ar'))
);
--> statement-breakpoint
CREATE TABLE "visitors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text,
	"guest_token_hash" text,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locale" text DEFAULT 'en' NOT NULL,
	CONSTRAINT "visitors_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "visitors_guest_token_hash_unique" UNIQUE("guest_token_hash"),
	CONSTRAINT "visitors_identity_xor" CHECK (("visitors"."user_id" IS NOT NULL) <> ("visitors"."guest_token_hash" IS NOT NULL)),
	CONSTRAINT "visitors_guest_hash_format" CHECK ("visitors"."guest_token_hash" IS NULL OR "visitors"."guest_token_hash" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "visitors_seen_order" CHECK ("visitors"."last_seen_at" >= "visitors"."first_seen_at"),
	CONSTRAINT "visitors_locale" CHECK ("visitors"."locale" IN ('en', 'ur', 'ar'))
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "two_factor" ADD CONSTRAINT "two_factor_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_accounts" ADD CONSTRAINT "admin_accounts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_audit_logs" ADD CONSTRAINT "admin_audit_logs_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_updated_by_admin_accounts_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."admin_accounts"("user_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_visitor_id_visitors_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_profiles" ADD CONSTRAINT "health_profiles_visitor_id_visitors_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scans" ADD CONSTRAINT "scans_visitor_id_visitors_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scans" ADD CONSTRAINT "scans_session_visitor_fk" FOREIGN KEY ("visitor_session_id","visitor_id") REFERENCES "public"."visitor_sessions"("id","visitor_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visitor_sessions" ADD CONSTRAINT "visitor_sessions_visitor_id_visitors_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visitors" ADD CONSTRAINT "visitors_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "twoFactor_secret_idx" ON "two_factor" USING btree ("secret");--> statement-breakpoint
CREATE INDEX "twoFactor_userId_idx" ON "two_factor" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "admin_audit_logs_created_idx" ON "admin_audit_logs" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "admin_audit_logs_actor_created_idx" ON "admin_audit_logs" USING btree ("actor_user_id","created_at");--> statement-breakpoint
CREATE INDEX "admin_audit_logs_target_idx" ON "admin_audit_logs" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "consents_current_visitor_purpose_unique" ON "consents" USING btree ("visitor_id","purpose") WHERE "consents"."withdrawn_at" IS NULL;--> statement-breakpoint
CREATE INDEX "consents_visitor_granted_idx" ON "consents" USING btree ("visitor_id","granted_at");--> statement-breakpoint
CREATE INDEX "health_profiles_country_idx" ON "health_profiles" USING btree ("country");--> statement-breakpoint
CREATE INDEX "health_profiles_updated_idx" ON "health_profiles" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "health_profiles_diabetes_idx" ON "health_profiles" USING btree ("diabetes");--> statement-breakpoint
CREATE INDEX "health_profiles_hypertension_idx" ON "health_profiles" USING btree ("hypertension");--> statement-breakpoint
CREATE INDEX "health_profiles_anemia_idx" ON "health_profiles" USING btree ("anemia");--> statement-breakpoint
CREATE INDEX "health_profiles_constipation_idx" ON "health_profiles" USING btree ("constipation");--> statement-breakpoint
CREATE INDEX "health_profiles_weight_management_idx" ON "health_profiles" USING btree ("weight_management");--> statement-breakpoint
CREATE INDEX "scans_created_idx" ON "scans" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "scans_visitor_created_idx" ON "scans" USING btree ("visitor_id","created_at","id");--> statement-breakpoint
CREATE INDEX "scans_session_visitor_idx" ON "scans" USING btree ("visitor_session_id","visitor_id");--> statement-breakpoint
CREATE INDEX "scans_fruit_created_idx" ON "scans" USING btree ("fruit_type","created_at");--> statement-breakpoint
CREATE INDEX "scans_variety_created_idx" ON "scans" USING btree ("variety","created_at");--> statement-breakpoint
CREATE INDEX "scans_outcome_created_idx" ON "scans" USING btree ("outcome","created_at");--> statement-breakpoint
CREATE INDEX "subscribers_subscribed_idx" ON "subscribers" USING btree ("subscribed_at","id");--> statement-breakpoint
CREATE INDEX "subscribers_status_idx" ON "subscribers" USING btree ("status");--> statement-breakpoint
CREATE INDEX "visitor_sessions_visitor_started_idx" ON "visitor_sessions" USING btree ("visitor_id","started_at");--> statement-breakpoint
CREATE INDEX "visitors_last_seen_idx" ON "visitors" USING btree ("last_seen_at","id");--> statement-breakpoint
CREATE INDEX "visitors_locale_idx" ON "visitors" USING btree ("locale");