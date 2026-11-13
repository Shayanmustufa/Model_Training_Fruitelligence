import { createHash, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import sharp from "sharp";
import {
  CHUNK_BYTES,
  parseManifest,
  WorkbenchServiceError,
  type WorkbenchJob,
  type WorkbenchManifest,
  type WorkbenchStatus,
  type WorkbenchTrainingStatus,
} from "./contracts";

const sha = (b: Buffer | string) =>
  createHash("sha256").update(b).digest("hex");
export const manifestSha256 = (input: unknown) =>
  sha(JSON.stringify(parseManifest(input)));
type Row = {
  id: string;
  owner_id: string;
  draft_id: string;
  revision: string;
  manifest: WorkbenchManifest;
  manifest_sha256: string;
  expected_bytes: string;
  uploaded_bytes: string;
  image_count: number;
  status: WorkbenchStatus;
  training_status: WorkbenchTrainingStatus;
  training_updated_at: Date | null;
  created_at: Date;
  expires_at: Date;
  received_at: Date | null;
  estimated_ready_at: Date | null;
  payload_purged_at: Date | null;
};
const metadata = (r: Row): WorkbenchJob => ({
  id: r.id,
  draftId: r.draft_id,
  revision: Number(r.revision),
  status: r.status,
  trainingStatus: r.training_status,
  trainingUpdatedAt: r.training_updated_at ? new Date(r.training_updated_at).toISOString() : null,
  expectedBytes: Number(r.expected_bytes),
  uploadedBytes: Number(r.uploaded_bytes),
  imageCount: r.image_count,
  createdAt: new Date(r.created_at).toISOString(),
  expiresAt: new Date(r.expires_at).toISOString(),
  receivedAt: r.received_at ? new Date(r.received_at).toISOString() : null,
  estimatedReadyAt: r.estimated_ready_at
    ? new Date(r.estimated_ready_at).toISOString()
    : null,
  payloadPurgedAt: r.payload_purged_at
    ? new Date(r.payload_purged_at).toISOString()
    : null,
  manifestSha256: r.manifest_sha256,
});
const failure = (code: string, status = 409): never => {
  throw new WorkbenchServiceError(code, status);
};
export function createWorkbenchService(
  pool: Pick<Pool, "connect" | "query">,
  options: { stagingLimitBytes?: number; databaseLimitBytes?: number } = {},
) {
  const limit = options.stagingLimitBytes ?? 500_000_000,
    dbLimit = options.databaseLimitBytes ?? 850_000_000;
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 500_000_000 ||
    !Number.isSafeInteger(dbLimit) ||
    dbLimit < 1 ||
    dbLimit > 950_000_000
  )
    throw new Error("Invalid workbench capacity configuration");
  async function tx<T>(action: (c: PoolClient) => Promise<T>): Promise<T> {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const result = await action(c);
      await c.query("COMMIT");
      return result;
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
  }
  async function lockQuota(c: PoolClient) {
    await c.query("SELECT pg_advisory_xact_lock(491703264)");
  }
  async function audit(
    c: PoolClient,
    owner: string,
    id: string,
    action: string,
  ) {
    await c.query(
      "INSERT INTO admin_audit_logs(id,actor_user_id,action,target_type,target_id,outcome) VALUES($1,$2,$3,'workbench_submission',$4,'success')",
      [randomUUID(), owner, `workbench.${action}`, id],
    );
  }
  async function capacity(c: Pick<PoolClient, "query">) {
    const r = await c.query(
      "SELECT COALESCE(sum(expected_bytes),0)::text AS reserved,COALESCE(sum(uploaded_bytes),0)::text AS uploaded FROM workbench_submissions WHERE payload_purged_at IS NULL",
    );
    const d = await c.query(
      "SELECT pg_database_size(current_database())::text AS bytes",
    );
    return {
      reservedBytes: Number(r.rows[0].reserved),
      uploadedBytes: Number(r.rows[0].uploaded),
      limitBytes: limit,
      databaseBytes: Number(d.rows[0].bytes),
    };
  }
  async function room(c: PoolClient, extra = 0) {
    const v = await capacity(c);
    if (v.reservedBytes + extra > limit || v.databaseBytes >= dbLimit)
      failure("CAPACITY_EXCEEDED", 413);
    return v;
  }
  async function owned(c: PoolClient, owner: string, id: string) {
    const r = await c.query<Row>(
      "SELECT * FROM workbench_submissions WHERE id=$1 AND owner_id=$2 FOR UPDATE",
      [id, owner],
    );
    if (!r.rows[0]) failure("NOT_FOUND", 404);
    return r.rows[0];
  }
  function active(r: Row) {
    if (r.status !== "uploading") failure("SUBMISSION_IMMUTABLE");
    if (r.payload_purged_at || new Date(r.expires_at).getTime() <= Date.now())
      failure("SUBMISSION_EXPIRED", 410);
  }
  async function lease(
    c: PoolClient,
    connector: string,
    id: string,
    leaseId: string,
    allowReceived = false,
  ) {
    const r = await c.query<Row>(
      "SELECT * FROM workbench_submissions WHERE id=$1 FOR UPDATE",
      [id],
    );
    if (!r.rows[0]) failure("NOT_FOUND", 404);
    const job = r.rows[0];
    const v = await c.query(
      "SELECT * FROM workbench_pull_leases WHERE job_id=$1 AND connector_id=$2 AND lease_id=$3",
      [id, connector, leaseId],
    );
    if (
      !v.rows[0] ||
      (!(allowReceived && job.status === "received" && v.rows[0].received_at) &&
        !(
          job.status === "downloading" &&
          new Date(v.rows[0].expires_at).getTime() > Date.now()
        ))
    )
      failure("LEASE_INVALID", 409);
    return job;
  }
  async function purge(c: PoolClient, id: string, status?: string) {
    await c.query("DELETE FROM workbench_image_chunks WHERE job_id=$1", [id]);
    await c.query(
      "UPDATE workbench_submissions SET payload_purged_at=now(), uploaded_bytes=0, status=COALESCE($2,status) WHERE id=$1",
      [id, status ?? null],
    );
    const owner = await c.query(
      "SELECT owner_id FROM workbench_submissions WHERE id=$1",
      [id],
    );
    await audit(
      c,
      owner.rows[0].owner_id,
      id,
      status === "cancelled" ? "cancel" : "purge",
    );
  }
  return {
    async create(owner: string, input: unknown) {
      const manifest = parseManifest(input),
        encoded = JSON.stringify(manifest),
        hash = sha(encoded);
      return tx(async (c) => {
        await lockQuota(c);
        const existing = await c.query<Row>(
          "SELECT * FROM workbench_submissions WHERE owner_id=$1 AND draft_id=$2 AND revision=$3 FOR UPDATE",
          [owner, manifest.draftId, manifest.revision],
        );
        if (existing.rows[0]) {
          if (existing.rows[0].manifest_sha256 !== hash)
            failure("REVISION_CONFLICT");
          return { job: metadata(existing.rows[0]) };
        }
        const images = manifest.varieties.flatMap((v) => v.images),
          bytes = images.reduce((n, i) => n + i.size, 0);
        await room(c, bytes);
        const id = randomUUID();
        const inserted = await c.query<Row>(
          "INSERT INTO workbench_submissions(id,owner_id,draft_id,revision,manifest,manifest_sha256,expected_bytes,image_count) VALUES($1,$2,$3,$4,$5::jsonb,$6,$7,$8) RETURNING *",
          [
            id,
            owner,
            manifest.draftId,
            manifest.revision,
            encoded,
            hash,
            bytes,
            images.length,
          ],
        );
        for (const v of manifest.varieties)
          for (const i of v.images)
            await c.query(
              "INSERT INTO workbench_images(job_id,image_id,class_id,name,media_type,size,width,height,sha256) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
              [
                id,
                i.id,
                v.id,
                i.name,
                i.type,
                i.size,
                i.width,
                i.height,
                i.sha256,
              ],
            );
        await audit(c, owner, id, "create");
        return { job: metadata(inserted.rows[0]) };
      });
    },
    async list(owner: string) {
      const jobs = await pool.query<Row>(
        "SELECT id,draft_id,revision,status,training_status,training_updated_at,expected_bytes,uploaded_bytes,image_count,created_at,expires_at,received_at,estimated_ready_at,payload_purged_at,manifest_sha256 FROM workbench_submissions WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 50",
        [owner],
      );
      return { jobs: jobs.rows.map(metadata), capacity: await capacity(pool) };
    },
    async status(owner: string, id: string) {
      return tx(async (c) => {
        const r = await owned(c, owner, id);
        const chunks = await c.query(
          'SELECT image_id AS "imageId", chunk_index AS index,sha256 FROM workbench_image_chunks WHERE job_id=$1 ORDER BY image_id,chunk_index',
          [id],
        );
        return { job: metadata(r), uploaded: chunks.rows };
      });
    },
    async setTrainingStatus(owner: string, id: string, next: WorkbenchTrainingStatus) {
      if (!["in_progress", "completed", "failed"].includes(next)) failure("INVALID_REQUEST", 400);
      return tx(async (c) => {
        const job = await owned(c, owner, id);
        if (!["queued", "downloading", "failed", "received"].includes(job.status)) failure("INVALID_STATE");
        const allowed: Record<WorkbenchTrainingStatus, WorkbenchTrainingStatus[]> = {
          not_started: ["in_progress"], in_progress: ["completed", "failed"],
          completed: ["in_progress"], failed: ["in_progress"],
        };
        if (job.training_status !== next && !allowed[job.training_status]?.includes(next)) failure("INVALID_STATE");
        if (job.training_status === next) return { job: metadata(job) };
        const updated = await c.query<Row>(
          "UPDATE workbench_submissions SET training_status=$2,training_updated_at=now() WHERE id=$1 RETURNING *",
          [id, next],
        );
        await audit(c, owner, id, `training.${next}`);
        return { job: metadata(updated.rows[0]) };
      });
    },
    async receivedManifest(owner: string, id: string) {
      return tx(async (c) => {
        const job = await owned(c, owner, id);
        if (job.status !== "received" || !job.received_at) failure("NOT_RECEIVED");
        const manifest = parseManifest(job.manifest);
        return { submissionId: job.id, revision: Number(job.revision), manifestSha256: job.manifest_sha256,
          classes: manifest.varieties.map(({ id, name }) => ({ id, name })) };
      });
    },
    async auditCandidate(owner: string, id: string, action: "import" | "classify") {
      return tx(async (c) => { await owned(c, owner, id); await audit(c, owner, id, `candidate.${action}`); });
    },
    async putChunk(
      owner: string,
      id: string,
      imageId: string,
      index: number,
      bytes: Buffer,
    ) {
      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index > 9 ||
        bytes.length < 1 ||
        bytes.length > CHUNK_BYTES
      )
        failure("INVALID_CHUNK", 400);
      const hash = sha(bytes);
      return tx(async (c) => {
        await lockQuota(c);
        const job = await owned(c, owner, id);
        active(job);
        const image = await c.query(
          "SELECT size,verified_at FROM workbench_images WHERE job_id=$1 AND image_id=$2",
          [id, imageId],
        );
        if (!image.rows[0]) failure("NOT_FOUND", 404);
        const size = Number(image.rows[0].size);
        if (
          index >= Math.ceil(size / CHUNK_BYTES) ||
          bytes.length !== Math.min(CHUNK_BYTES, size - index * CHUNK_BYTES)
        )
          failure("INVALID_CHUNK", 400);
        const previous = await c.query(
          "SELECT sha256 FROM workbench_image_chunks WHERE job_id=$1 AND image_id=$2 AND chunk_index=$3",
          [id, imageId, index],
        );
        if (previous.rows[0]) {
          if (previous.rows[0].sha256 !== hash) failure("CHUNK_CONFLICT");
          return { sha256: hash };
        }
        if (image.rows[0].verified_at) failure("IMAGE_IMMUTABLE");
        await room(c);
        await c.query(
          "INSERT INTO workbench_image_chunks(job_id,image_id,chunk_index,bytes,sha256) VALUES($1,$2,$3,$4,$5)",
          [id, imageId, index, bytes, hash],
        );
        await c.query(
          "UPDATE workbench_submissions SET uploaded_bytes=uploaded_bytes+$2 WHERE id=$1",
          [id, bytes.length],
        );
        return { sha256: hash };
      });
    },
    async validateImage(owner: string, id: string, imageId: string) {
      return tx(async (c) => {
        const job = await owned(c, owner, id);
        active(job);
        const r = await c.query(
          "SELECT * FROM workbench_images WHERE job_id=$1 AND image_id=$2",
          [id, imageId],
        );
        const i = r.rows[0];
        if (!i) failure("NOT_FOUND", 404);
        if (i.verified_at) return { job: metadata(job) };
        const chunks = await c.query(
          "SELECT chunk_index,bytes FROM workbench_image_chunks WHERE job_id=$1 AND image_id=$2 ORDER BY chunk_index",
          [id, imageId],
        );
        if (
          chunks.rows.length !== Math.ceil(i.size / CHUNK_BYTES) ||
          chunks.rows.some((v, n) => v.chunk_index !== n)
        )
          failure("UPLOAD_INCOMPLETE");
        const bytes = Buffer.concat(chunks.rows.map((v) => v.bytes));
        if (bytes.length !== i.size || sha(bytes) !== i.sha256)
          failure("IMAGE_HASH_MISMATCH", 400);
        try {
          const decoder = sharp(bytes, {
            failOn: "warning",
            limitInputPixels: 25_000_000,
          });
          const m = await decoder.metadata();
          const type = {
            jpeg: "image/jpeg",
            png: "image/png",
            webp: "image/webp",
          }[m.format as "jpeg" | "png" | "webp"];
          if (
            type !== i.media_type ||
            (m.autoOrient?.width ?? m.width) !== i.width ||
            (m.autoOrient?.height ?? m.height) !== i.height ||
            (m.pages ?? 1) !== 1
          )
            failure("INVALID_IMAGE", 400);
          await decoder.raw().toBuffer();
        } catch (e) {
          if (e instanceof WorkbenchServiceError) throw e;
          failure("INVALID_IMAGE", 400);
        }
        await c.query(
          "UPDATE workbench_images SET verified_at=now() WHERE job_id=$1 AND image_id=$2",
          [id, imageId],
        );
        return { job: metadata(job) };
      });
    },
    async finalize(owner: string, id: string) {
      return tx(async (c) => {
        const job = await owned(c, owner, id);
        if (["queued", "downloading", "failed", "received"].includes(job.status))
          return { job: metadata(job) };
        active(job);
        const r = await c.query(
          "SELECT count(*)::int AS count FROM workbench_images WHERE job_id=$1 AND verified_at IS NOT NULL",
          [id],
        );
        if (
          r.rows[0].count !== job.image_count ||
          Number(job.expected_bytes) !== Number(job.uploaded_bytes)
        )
          failure("UPLOAD_INCOMPLETE");
        const updated = await c.query<Row>(
          "UPDATE workbench_submissions SET status='queued',estimated_ready_at=now()+interval '45 minutes' WHERE id=$1 RETURNING *",
          [id],
        );
        await audit(c, owner, id, "finalize");
        return { job: metadata(updated.rows[0]) };
      });
    },
    async cancel(owner: string, id: string) {
      return tx(async (c) => {
        await lockQuota(c);
        const job = await owned(c, owner, id);
        if (job.status === "cancelled") return { job: metadata(job) };
        const held = await c.query(
          "SELECT 1 FROM workbench_pull_leases WHERE job_id=$1 AND expires_at>now() AND received_at IS NULL",
          [id],
        );
        if (held.rows.length) failure("TRANSFER_ACTIVE");
        if (job.status === "expired") failure("SUBMISSION_EXPIRED", 410);
        await purge(c, id, "cancelled");
        return {
          job: metadata(
            (
              await c.query<Row>(
                "SELECT * FROM workbench_submissions WHERE id=$1",
                [id],
              )
            ).rows[0],
          ),
        };
      });
    },
    async claim(connector: string) {
      return tx(async (c) => {
        const selected = await c.query<Row>(
          "SELECT s.* FROM workbench_submissions s LEFT JOIN workbench_pull_leases l ON l.job_id=s.id WHERE s.status IN ('queued','downloading','failed') AND s.payload_purged_at IS NULL AND s.expires_at>now() AND (l.job_id IS NULL OR l.expires_at<=now()) ORDER BY s.created_at FOR UPDATE OF s SKIP LOCKED LIMIT 1",
        );
        const job = selected.rows[0];
        if (!job) return null;
        const leaseId = randomUUID();
        const l = await c.query(
          "INSERT INTO workbench_pull_leases(job_id,lease_id,connector_id,expires_at) VALUES($1,$2,$3,now()+interval '5 minutes') ON CONFLICT(job_id) DO UPDATE SET lease_id=excluded.lease_id,connector_id=excluded.connector_id,expires_at=excluded.expires_at,received_at=NULL RETURNING expires_at",
          [job.id, leaseId, connector],
        );
        await c.query(
          "UPDATE workbench_submissions SET status='downloading' WHERE id=$1",
          [job.id],
        );
        await audit(c, job.owner_id, job.id, "claim");
        return {
          jobId: job.id,
          leaseId,
          leaseExpiresAt: new Date(l.rows[0].expires_at).toISOString(),
          manifest: job.manifest,
          manifestSha256: job.manifest_sha256,
          chunkBytes: CHUNK_BYTES,
        };
      });
    },
    async heartbeat(connector: string, id: string, leaseId: string) {
      return tx(async (c) => {
        await lease(c, connector, id, leaseId);
        const r = await c.query(
          "UPDATE workbench_pull_leases SET expires_at=now()+interval '5 minutes' WHERE job_id=$1 RETURNING expires_at",
          [id],
        );
        return { leaseExpiresAt: new Date(r.rows[0].expires_at).toISOString() };
      });
    },
    async getChunk(
      connector: string,
      id: string,
      leaseId: string,
      imageId: string,
      index: number,
    ) {
      return tx(async (c) => {
        await lease(c, connector, id, leaseId);
        const r = await c.query(
          "SELECT bytes FROM workbench_image_chunks WHERE job_id=$1 AND image_id=$2 AND chunk_index=$3",
          [id, imageId, index],
        );
        if (!r.rows[0]) failure("NOT_FOUND", 404);
        return r.rows[0].bytes as Buffer;
      });
    },
    async receipt(
      connector: string,
      id: string,
      leaseId: string,
      manifestSha256: string,
    ) {
      return tx(async (c) => {
        const job = await lease(c, connector, id, leaseId, true);
        if (job.manifest_sha256 !== manifestSha256)
          failure("MANIFEST_HASH_MISMATCH", 400);
        if (job.status === "received") return { job: metadata(job) };
        await c.query(
          "UPDATE workbench_pull_leases SET received_at=now() WHERE job_id=$1",
          [id],
        );
        const r = await c.query<Row>(
          "UPDATE workbench_submissions SET status='received',received_at=now() WHERE id=$1 RETURNING *",
          [id],
        );
        await audit(c, job.owner_id, id, "receipt");
        return { job: metadata(r.rows[0]) };
      });
    },
    async fail(connector: string, id: string, leaseId: string) {
      return tx(async (c) => {
        await lease(c, connector, id, leaseId);
        await c.query("DELETE FROM workbench_pull_leases WHERE job_id=$1", [
          id,
        ]);
        const r = await c.query<Row>(
          "UPDATE workbench_submissions SET status='failed' WHERE id=$1 RETURNING *",
          [id],
        );
        return { job: metadata(r.rows[0]) };
      });
    },
    async cleanup() {
      return tx(async (c) => {
        await lockQuota(c);
        const r = await c.query<Row>(
          "SELECT s.* FROM workbench_submissions s WHERE s.payload_purged_at IS NULL AND ((s.status='received' AND s.received_at<now()-interval '24 hours') OR (s.status IN ('uploading','queued','downloading','failed') AND s.expires_at<=now())) AND NOT EXISTS(SELECT 1 FROM workbench_pull_leases l WHERE l.job_id=s.id AND l.expires_at>now() AND l.received_at IS NULL) FOR UPDATE OF s",
        );
        for (const job of r.rows)
          await purge(
            c,
            job.id,
            job.status === "received" ? undefined : "expired",
          );
        return { purged: r.rows.length };
      });
    },
  };
}
