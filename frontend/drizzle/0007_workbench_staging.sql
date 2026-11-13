CREATE TABLE "workbench_image_chunks" (
	"job_id" uuid NOT NULL,
	"image_id" uuid NOT NULL,
	"chunk_index" integer NOT NULL,
	"bytes" "bytea" NOT NULL,
	"sha256" text NOT NULL,
	CONSTRAINT "workbench_image_chunks_job_id_image_id_chunk_index_pk" PRIMARY KEY("job_id","image_id","chunk_index"),
	CONSTRAINT "workbench_image_chunks_index" CHECK ("workbench_image_chunks"."chunk_index" BETWEEN 0 AND 9),
	CONSTRAINT "workbench_image_chunks_bytes" CHECK (octet_length("workbench_image_chunks"."bytes") BETWEEN 1 AND 1048576),
	CONSTRAINT "workbench_image_chunks_hash" CHECK ("workbench_image_chunks"."sha256" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
CREATE TABLE "workbench_images" (
	"job_id" uuid NOT NULL,
	"image_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"name" text NOT NULL,
	"media_type" text NOT NULL,
	"size" integer NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"sha256" text NOT NULL,
	"verified_at" timestamp with time zone,
	CONSTRAINT "workbench_images_job_id_image_id_pk" PRIMARY KEY("job_id","image_id"),
	CONSTRAINT "workbench_images_job_hash_unique" UNIQUE("job_id","sha256"),
	CONSTRAINT "workbench_images_type" CHECK ("workbench_images"."media_type" IN ('image/jpeg','image/png','image/webp')),
	CONSTRAINT "workbench_images_size" CHECK ("workbench_images"."size" BETWEEN 1 AND 10485760),
	CONSTRAINT "workbench_images_width" CHECK ("workbench_images"."width" BETWEEN 64 AND 8192),
	CONSTRAINT "workbench_images_height" CHECK ("workbench_images"."height" BETWEEN 64 AND 8192),
	CONSTRAINT "workbench_images_pixels" CHECK ("workbench_images"."width"::bigint*"workbench_images"."height"<=25000000),
	CONSTRAINT "workbench_images_hash" CHECK ("workbench_images"."sha256" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
CREATE TABLE "workbench_pull_leases" (
	"job_id" uuid PRIMARY KEY NOT NULL,
	"lease_id" uuid NOT NULL,
	"connector_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone,
	CONSTRAINT "workbench_pull_leases_lease_id_unique" UNIQUE("lease_id")
);
--> statement-breakpoint
CREATE TABLE "workbench_submissions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"draft_id" uuid NOT NULL,
	"revision" bigint NOT NULL,
	"manifest" jsonb NOT NULL,
	"manifest_sha256" text NOT NULL,
	"expected_bytes" bigint NOT NULL,
	"uploaded_bytes" bigint DEFAULT 0 NOT NULL,
	"image_count" integer NOT NULL,
	"status" text DEFAULT 'uploading' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone DEFAULT now()+interval '7 days' NOT NULL,
	"received_at" timestamp with time zone,
	"estimated_ready_at" timestamp with time zone,
	"payload_purged_at" timestamp with time zone,
	CONSTRAINT "workbench_submissions_owner_draft_revision_unique" UNIQUE("owner_id","draft_id","revision"),
	CONSTRAINT "workbench_submissions_revision" CHECK ("workbench_submissions"."revision">=0),
	CONSTRAINT "workbench_submissions_manifest_hash" CHECK ("workbench_submissions"."manifest_sha256" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "workbench_submissions_expected_bytes" CHECK ("workbench_submissions"."expected_bytes">0 AND "workbench_submissions"."expected_bytes"<=209715200),
	CONSTRAINT "workbench_submissions_uploaded_bytes" CHECK ("workbench_submissions"."uploaded_bytes">=0 AND "workbench_submissions"."uploaded_bytes"<="workbench_submissions"."expected_bytes"),
	CONSTRAINT "workbench_submissions_image_count" CHECK ("workbench_submissions"."image_count" BETWEEN 1 AND 500),
	CONSTRAINT "workbench_submissions_status" CHECK ("workbench_submissions"."status" IN ('uploading','queued','downloading','failed','received','cancelled','expired'))
);
--> statement-breakpoint
ALTER TABLE "workbench_image_chunks" ADD CONSTRAINT "workbench_image_chunks_job_id_image_id_workbench_images_job_id_image_id_fk" FOREIGN KEY ("job_id","image_id") REFERENCES "public"."workbench_images"("job_id","image_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workbench_images" ADD CONSTRAINT "workbench_images_job_id_workbench_submissions_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."workbench_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workbench_pull_leases" ADD CONSTRAINT "workbench_pull_leases_job_id_workbench_submissions_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."workbench_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workbench_submissions" ADD CONSTRAINT "workbench_submissions_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "workbench_submissions_owner_created_idx" ON "workbench_submissions" USING btree ("owner_id","created_at");--> statement-breakpoint
CREATE INDEX "workbench_submissions_status_created_idx" ON "workbench_submissions" USING btree ("status","created_at");