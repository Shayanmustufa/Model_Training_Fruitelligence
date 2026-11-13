import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import sharp from "sharp";
import type { Pool } from "pg";
import { createWorkbenchService, manifestSha256 } from "../src/lib/model-workbench/service";
import { parseManifest, WorkbenchServiceError } from "../src/lib/model-workbench/contracts";
async function main() {
  const db = new PGlite();
  try {
  await db.exec(
    "CREATE TABLE public.\"user\"(id text PRIMARY KEY); INSERT INTO public.\"user\" VALUES('owner'),('other'); CREATE TABLE admin_audit_logs(id uuid,actor_user_id text,action text,target_type text,target_id text,outcome text);",
  );
  await db.exec(
    readFileSync(new URL("../drizzle/0007_workbench_staging.sql", import.meta.url), "utf8"),
  );
  await db.exec(readFileSync(new URL("../drizzle/0008_outgoing_the_renegades.sql", import.meta.url), "utf8"));
  const query = async (text: string, values?: unknown[]) => {
    if (text.includes("pg_advisory_xact_lock")) return { rows: [] };
    if (text.includes("pg_database_size"))
      return { rows: [{ bytes: "10000" }] };
    return db.query(text, values);
  };
  const adapter = {
    query,
    connect: async () => ({ query, release() {} }),
  } as unknown as Pick<Pool, "query" | "connect">;
  const svc = createWorkbenchService(adapter),
    image = await sharp({
      create: { width: 64, height: 64, channels: 3, background: "red" },
    })
      .png()
      .toBuffer();
  const manifest = {
    version: 1,
    draftId: randomUUID(),
    revision: 1,
    varieties: [
      {
        id: randomUUID(),
        name: "  Ajwa  ",
        images: [
          {
            id: randomUUID(),
            name: "a.png",
            type: "image/png",
            size: image.length,
            width: 64,
            height: 64,
            sha256: createHash("sha256").update(image).digest("hex"),
          },
        ],
      },
    ],
  };
  let checks = 0;
  async function rejects(code: string, fn: () => Promise<unknown>) {
    await assert.rejects(
      fn,
      (e: unknown) => e instanceof WorkbenchServiceError && e.code === code,
    );
    checks++;
  }
  const created = await svc.create("owner", manifest),
    id = created.job.id,
    imgId = manifest.varieties[0].images[0].id;
  assert.equal(created.job.status, "uploading");
  checks++;
  assert.equal(created.job.trainingStatus, "not_started");
  checks++;
  await rejects("INVALID_STATE", () => svc.setTrainingStatus("owner", id, "in_progress"));
  await rejects("NOT_FOUND", () => svc.setTrainingStatus("other", id, "in_progress"));
  assert.equal(created.job.estimatedReadyAt, null);
  checks++;
  assert.equal((await svc.create("owner", manifest)).job.id, id);
  checks++;
  assert.equal(created.job.manifestSha256, manifestSha256(manifest));
  checks++;
  await rejects("NOT_FOUND", () => svc.status("other", id));
  await rejects("NOT_FOUND", () => svc.receivedManifest("other", id));
  await rejects("NOT_RECEIVED", () => svc.receivedManifest("owner", id));
  await rejects("REVISION_CONFLICT", () =>
    svc.create("owner", {
      ...manifest,
      varieties: [{ ...manifest.varieties[0], name: "Sukkari" }],
    }),
  );
  await rejects("UPLOAD_INCOMPLETE", () => svc.finalize("owner", id));
  await svc.putChunk("owner", id, imgId, 0, image);
  await svc.putChunk("owner", id, imgId, 0, image);
  assert.equal((await svc.status("owner", id)).job.uploadedBytes, image.length);
  checks++;
  await rejects("CHUNK_CONFLICT", () =>
    svc.putChunk("owner", id, imgId, 0, Buffer.alloc(image.length)),
  );
  await svc.validateImage("owner", id, imgId);
  const finalizeStartedAt = Date.now();
  const queued = await svc.finalize("owner", id);
  const finalizeFinishedAt = Date.now();
  assert.equal(queued.job.status, "queued");
  assert.ok(queued.job.estimatedReadyAt);
  const estimatedReadyAt = Date.parse(queued.job.estimatedReadyAt!);
  assert.ok(estimatedReadyAt >= finalizeStartedAt + 45 * 60 * 1000 - 5000);
  assert.ok(estimatedReadyAt <= finalizeFinishedAt + 45 * 60 * 1000 + 5000);
  checks++;
  const repeatedFinalize = await svc.finalize("owner", id);
  assert.equal(repeatedFinalize.job.estimatedReadyAt, queued.job.estimatedReadyAt);
  assert.equal((await svc.status("owner", id)).job.status, "queued");
  checks++;
  const trainingStarted = await svc.setTrainingStatus("owner", id, "in_progress");
  assert.equal(trainingStarted.job.trainingStatus, "in_progress");
  assert.equal(trainingStarted.job.status, "queued");
  assert.equal((await svc.list("owner")).jobs.find(job => job.id === id)?.trainingStatus, "in_progress");
  await rejects("INVALID_STATE", () => svc.setTrainingStatus("owner", id, "failed").then(() => svc.setTrainingStatus("owner", id, "completed")));
  assert.equal((await svc.setTrainingStatus("owner", id, "in_progress")).job.trainingStatus, "in_progress");
  checks++;
  const claim = await svc.claim("connector");
  assert.ok(claim);
  assert.equal(await svc.claim("second"), null);
  checks++;
  await rejects("LEASE_INVALID", () =>
    svc.heartbeat("second", id, claim!.leaseId),
  );
  await rejects("TRANSFER_ACTIVE", () => svc.cancel("owner", id));
  const downloaded = await svc.getChunk(
    "connector",
    id,
    claim!.leaseId,
    imgId,
    0,
  );
  assert.deepEqual(Buffer.from(downloaded), image);
  checks++;
  const receipt = await svc.receipt(
    "connector",
    id,
    claim!.leaseId,
    claim!.manifestSha256,
  );
  assert.equal(receipt.job.status, "received");
  assert.equal(receipt.job.trainingStatus, "in_progress");
  assert.equal((await svc.setTrainingStatus("owner", id, "completed")).job.trainingStatus, "completed");
  assert.equal(receipt.job.estimatedReadyAt, queued.job.estimatedReadyAt);
  checks++;
  assert.equal(
    (await svc.receipt("connector", id, claim!.leaseId, claim!.manifestSha256))
      .job.receivedAt,
    receipt.job.receivedAt,
  );
  checks++;
  const binding = await svc.receivedManifest("owner", id);
  assert.deepEqual(binding, { submissionId: id, revision: manifest.revision,
    manifestSha256: claim!.manifestSha256, classes: parseManifest(manifest).varieties.map(({ id, name }) => ({ id, name })) });
  checks++;
  await db.exec(
    "UPDATE workbench_submissions SET received_at=now()-interval '25 hours'",
  );
  assert.equal((await svc.cleanup()).purged, 1);
  assert.equal((await svc.status("owner", id)).job.status, "received");
  assert.ok((await svc.status("owner", id)).job.payloadPurgedAt);
  checks++;
  assert.deepEqual(await svc.receivedManifest("owner", id), binding); checks++;
  await svc.cancel("owner", id);
  await rejects("NOT_RECEIVED", () => svc.receivedManifest("owner", id));
  const cap = createWorkbenchService(adapter, { stagingLimitBytes: 1 });
  await rejects("CAPACITY_EXCEEDED", () =>
    cap.create("owner", { ...manifest, draftId: randomUUID() }),
  );
  const j2 = await svc.create("owner", { ...manifest, draftId: randomUUID() });
  await svc.cancel("owner", j2.job.id);
  await rejects("SUBMISSION_IMMUTABLE", () =>
    svc.putChunk("owner", j2.job.id, imgId, 0, image),
  );
  const j3 = await svc.create("owner", { ...manifest, draftId: randomUUID() });
  await svc.putChunk("owner", j3.job.id, imgId, 0, image);
  await svc.validateImage("owner", j3.job.id, imgId);
  await svc.finalize("owner", j3.job.id);
  const first = await svc.claim("first");
  assert.ok(first);
  await db.exec(
    "UPDATE workbench_pull_leases SET expires_at=now()-interval '1 minute' WHERE job_id='" +
      j3.job.id +
      "'",
  );
  const replacement = await svc.claim("replacement");
  assert.ok(replacement);
  assert.notEqual(replacement.leaseId, first.leaseId);
  checks++;
  await rejects("LEASE_INVALID", () =>
    svc.receipt("first", j3.job.id, first.leaseId, first.manifestSha256),
  );
  await rejects("LEASE_INVALID", () =>
    svc.getChunk("first", j3.job.id, first.leaseId, imgId, 0),
  );
  await svc.heartbeat("replacement", j3.job.id, replacement.leaseId);
  await svc.fail("replacement", j3.job.id, replacement.leaseId);
  assert.equal((await svc.status("owner", j3.job.id)).job.status, "failed");
  checks++;
  const retry = await svc.claim("retry");
  assert.equal(retry?.jobId, j3.job.id);
  await svc.fail("retry", j3.job.id, retry!.leaseId);
  checks++;
  await svc.cancel("owner", j3.job.id);
  const wrong = {
    ...manifest,
    draftId: randomUUID(),
    varieties: [
      {
        ...manifest.varieties[0],
        images: [
          { ...manifest.varieties[0].images[0], sha256: "a".repeat(64) },
        ],
      },
    ],
  };
  const corrupt = await svc.create("owner", wrong);
  await svc.putChunk("owner", corrupt.job.id, imgId, 0, image);
  await rejects("IMAGE_HASH_MISMATCH", () =>
    svc.validateImage("owner", corrupt.job.id, imgId),
  );
  await svc.cancel("owner", corrupt.job.id);
  const broken = Buffer.alloc(image.length),
    brokenManifest = {
      ...wrong,
      draftId: randomUUID(),
      varieties: [
        {
          ...wrong.varieties[0],
          images: [
            {
              ...wrong.varieties[0].images[0],
              sha256: createHash("sha256").update(broken).digest("hex"),
            },
          ],
        },
      ],
    };
  const decode = await svc.create("owner", brokenManifest);
  await svc.putChunk("owner", decode.job.id, imgId, 0, broken);
  await rejects("INVALID_IMAGE", () =>
    svc.validateImage("owner", decode.job.id, imgId),
  );
  await db.exec(
    "UPDATE workbench_submissions SET expires_at=now()-interval '1 minute' WHERE id='" +
      decode.job.id +
      "'",
  );
  assert.equal((await svc.cleanup()).purged, 1);
  assert.equal(
    (await svc.status("owner", decode.job.id)).job.status,
    "expired",
  );
  checks++;
  const oriented=await sharp({create:{width:64,height:96,channels:3,background:"blue"}}).jpeg().withMetadata({orientation:6}).toBuffer();
  const orientedManifest={...manifest,draftId:randomUUID(),varieties:[{...manifest.varieties[0],images:[{...manifest.varieties[0].images[0],name:"rotated.jpg",type:"image/jpeg",width:96,height:64,size:oriented.length,sha256:createHash("sha256").update(oriented).digest("hex")}]}]};
  const rotated=await svc.create("owner",orientedManifest);await svc.putChunk("owner",rotated.job.id,imgId,0,oriented);await svc.validateImage("owner",rotated.job.id,imgId);await svc.finalize("owner",rotated.job.id);assert.equal((await svc.status("owner",rotated.job.id)).job.status,"queued");checks++;
  console.log(`${checks} service checks passed`);
  } finally { await db.close(); }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
