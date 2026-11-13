import { sql } from "drizzle-orm";
import { bigint, check, customType, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import type { WorkbenchManifest } from "../model-workbench/contracts";
const time = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});
export const workbenchSubmissions = pgTable(
  "workbench_submissions",
  {
    id: uuid("id").primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    draftId: uuid("draft_id").notNull(),
    revision: bigint("revision", { mode: "number" }).notNull(),
    manifest: jsonb("manifest").$type<WorkbenchManifest>().notNull(),
    manifestSha256: text("manifest_sha256").notNull(),
    expectedBytes: bigint("expected_bytes", { mode: "number" }).notNull(),
    uploadedBytes: bigint("uploaded_bytes", { mode: "number" })
      .notNull()
      .default(0),
    imageCount: integer("image_count").notNull(),
    status: text("status").notNull().default("uploading"),
    trainingStatus: text("training_status").notNull().default("not_started"),
    trainingUpdatedAt: time("training_updated_at"),
    createdAt: time("created_at").notNull().defaultNow(),
    expiresAt: time("expires_at")
      .notNull()
      .default(sql`now()+interval '7 days'`),
    receivedAt: time("received_at"),
    estimatedReadyAt: time("estimated_ready_at"),
    payloadPurgedAt: time("payload_purged_at"),
  },
  (t) => [
    unique("workbench_submissions_owner_draft_revision_unique").on(
      t.ownerId,
      t.draftId,
      t.revision,
    ),
    check("workbench_submissions_revision", sql`${t.revision}>=0`),
    check(
      "workbench_submissions_manifest_hash",
      sql`${t.manifestSha256} ~ '^[a-f0-9]{64}$'`,
    ),
    check(
      "workbench_submissions_expected_bytes",
      sql`${t.expectedBytes}>0 AND ${t.expectedBytes}<=209715200`,
    ),
    check(
      "workbench_submissions_uploaded_bytes",
      sql`${t.uploadedBytes}>=0 AND ${t.uploadedBytes}<=${t.expectedBytes}`,
    ),
    check(
      "workbench_submissions_image_count",
      sql`${t.imageCount} BETWEEN 1 AND 500`,
    ),
    check(
      "workbench_submissions_status",
      sql`${t.status} IN ('uploading','queued','downloading','failed','received','cancelled','expired')`,
    ),
    check("workbench_submissions_training_status", sql`${t.trainingStatus} IN ('not_started','in_progress','completed','failed')`),
    index("workbench_submissions_owner_created_idx").on(t.ownerId, t.createdAt),
    index("workbench_submissions_status_created_idx").on(t.status, t.createdAt),
  ],
);
export const workbenchImages = pgTable(
  "workbench_images",
  {
    jobId: uuid("job_id")
      .notNull()
      .references(() => workbenchSubmissions.id, { onDelete: "cascade" }),
    imageId: uuid("image_id").notNull(),
    classId: uuid("class_id").notNull(),
    name: text("name").notNull(),
    mediaType: text("media_type").notNull(),
    size: integer("size").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    sha256: text("sha256").notNull(),
    verifiedAt: time("verified_at"),
  },
  (t) => [
    primaryKey({ columns: [t.jobId, t.imageId] }),
    unique("workbench_images_job_hash_unique").on(t.jobId, t.sha256),
    check(
      "workbench_images_type",
      sql`${t.mediaType} IN ('image/jpeg','image/png','image/webp')`,
    ),
    check("workbench_images_size", sql`${t.size} BETWEEN 1 AND 10485760`),
    check("workbench_images_width", sql`${t.width} BETWEEN 64 AND 8192`),
    check("workbench_images_height", sql`${t.height} BETWEEN 64 AND 8192`),
    check(
      "workbench_images_pixels",
      sql`${t.width}::bigint*${t.height}<=25000000`,
    ),
    check("workbench_images_hash", sql`${t.sha256} ~ '^[a-f0-9]{64}$'`),
  ],
);
export const workbenchImageChunks = pgTable(
  "workbench_image_chunks",
  {
    jobId: uuid("job_id").notNull(),
    imageId: uuid("image_id").notNull(),
    chunkIndex: integer("chunk_index").notNull(),
    bytes: bytea("bytes").notNull(),
    sha256: text("sha256").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.jobId, t.imageId, t.chunkIndex] }),
    foreignKey({
      columns: [t.jobId, t.imageId],
      foreignColumns: [workbenchImages.jobId, workbenchImages.imageId],
    }).onDelete("cascade"),
    check("workbench_image_chunks_index", sql`${t.chunkIndex} BETWEEN 0 AND 9`),
    check(
      "workbench_image_chunks_bytes",
      sql`octet_length(${t.bytes}) BETWEEN 1 AND 1048576`,
    ),
    check("workbench_image_chunks_hash", sql`${t.sha256} ~ '^[a-f0-9]{64}$'`),
  ],
);
export const workbenchPullLeases = pgTable("workbench_pull_leases", {
  jobId: uuid("job_id")
    .primaryKey()
    .references(() => workbenchSubmissions.id, { onDelete: "cascade" }),
  leaseId: uuid("lease_id").notNull().unique(),
  connectorId: text("connector_id").notNull(),
  expiresAt: time("expires_at").notNull(),
  receivedAt: time("received_at"),
});
