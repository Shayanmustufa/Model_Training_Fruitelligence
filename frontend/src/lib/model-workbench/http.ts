import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { getAdminAccess } from "@/lib/auth/access";
import { AccessError } from "@/lib/auth/policy";
import { assertSameOrigin } from "@/lib/auth/http";
import { CHUNK_BYTES, WorkbenchServiceError } from "./contracts";
import { workbenchService } from "./runtime";
const privateHeaders = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie, Authorization",
  "X-Content-Type-Options": "nosniff",
};
function json(value: object, status = 200) {
  return Response.json(
    { ...value, serverNow: new Date().toISOString() },
    { status, headers: privateHeaders },
  );
}
function invalid(): never {
  throw new WorkbenchServiceError("INVALID_REQUEST", 400);
}
function uuid(value: unknown) {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
    ? value
    : invalid();
}
async function bytes(request: Request, limit: number) {
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new WorkbenchServiceError("REQUEST_TOO_LARGE", 413);
      }
      parts.push(next.value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(parts);
}
async function body(request: Request, limit = 4096) {
  const raw = await bytes(request, limit);
  let value: unknown;
  try {
    value = JSON.parse(raw.toString("utf8"));
  } catch {
    invalid();
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}
function connector(request: Request) {
  const expected = process.env.WORKBENCH_CONNECTOR_TOKEN_HASH;
  if (!expected || !/^[a-f0-9]{64}$/.test(expected))
    throw new WorkbenchServiceError("CONNECTOR_UNAVAILABLE", 503);
  const header = request.headers.get("authorization") ?? "";
  if (!/^Bearer [^\s]{32,256}$/.test(header))
    throw new WorkbenchServiceError("UNAUTHENTICATED", 401);
  const hash = createHash("sha256").update(header.slice(7)).digest();
  if (!timingSafeEqual(hash, Buffer.from(expected, "hex")))
    throw new WorkbenchServiceError("UNAUTHENTICATED", 401);
  const name = process.env.WORKBENCH_CONNECTOR_ID ?? "local-fyp";
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(name))
    throw new WorkbenchServiceError("CONNECTOR_UNAVAILABLE", 503);
  return name;
}
export async function handleWorkbench(
  request: Request,
  path: string[],
  internal: boolean,
) {
  try {
    const method = request.method;
    let owner = "",
      worker = "";
    if (internal) worker = connector(request);
    else {
      const access = await getAdminAccess(request.headers);
      owner = access.session.user.id;
      if (method !== "GET")
        assertSameOrigin(
          request,
          process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
        );
    }
    const [
      family,
      id,
      operation,
      imageId,
      imageOperation,
      indexText,
      ...extra
    ] = path;
    if (extra.length || family !== (internal ? "jobs" : "submissions"))
      return json({ code: "NOT_FOUND" }, 404);
    const service = workbenchService();
    if (!internal) {
      if (path.length === 1 && method === "GET")
        return json(await service.list(owner));
      if (path.length === 1 && method === "POST")
        return json(
          await service.create(owner, await body(request, 512 * 1024)),
          201,
        );
      uuid(id);
      if (path.length === 2 && method === "GET")
        return json(await service.status(owner, id));
      if (path.length === 3 && method === "POST" && operation === "training") {
        const { status } = await body(request);
        if (status !== "in_progress" && status !== "completed" && status !== "failed") invalid();
        return json(await service.setTrainingStatus(owner, id, status));
      }
      if (path.length === 3 && method === "POST" && operation === "finalize") {
        await body(request);
        return json(await service.finalize(owner, id));
      }
      if (path.length === 3 && method === "POST" && operation === "cancel") {
        if ((await body(request)).confirm !== true) invalid();
        return json(await service.cancel(owner, id));
      }
      if (
        path.length === 6 &&
        method === "PUT" &&
        operation === "images" &&
        imageOperation === "chunks"
      ) {
        uuid(imageId);
        if (!/^\d$/.test(indexText)) invalid();
        return json(
          await service.putChunk(
            owner,
            id,
            imageId,
            Number(indexText),
            await bytes(request, CHUNK_BYTES),
          ),
        );
      }
      if (
        path.length === 5 &&
        method === "POST" &&
        operation === "images" &&
        imageOperation === "validate"
      ) {
        uuid(imageId);
        await body(request);
        return json(await service.validateImage(owner, id, imageId));
      }
    } else {
      if (path.length === 2 && id === "claim" && method === "POST") {
        await body(request);
        return json({ job: await service.claim(worker) });
      }
      uuid(id);
      if (
        path.length === 6 &&
        operation === "images" &&
        imageOperation === "chunks" &&
        method === "GET"
      ) {
        uuid(imageId);
        if (!/^\d$/.test(indexText)) invalid();
        const leaseId = uuid(request.headers.get("X-Workbench-Lease"));
        const chunk = await service.getChunk(
          worker,
          id,
          leaseId,
          imageId,
          Number(indexText),
        );
        return new Response(new Uint8Array(chunk), {
          headers: {
            ...privateHeaders,
            "Content-Type": "application/octet-stream",
            "Content-Length": String(chunk.length),
          },
        });
      }
      if (path.length === 3 && method === "POST") {
        const b = await body(request),
          leaseId = uuid(b.leaseId);
        if (operation === "heartbeat")
          return json(await service.heartbeat(worker, id, leaseId));
        if (operation === "receipt") {
          if (
            typeof b.manifestSha256 !== "string" ||
            !/^[a-f0-9]{64}$/.test(b.manifestSha256)
          )
            invalid();
          return json(
            await service.receipt(worker, id, leaseId, b.manifestSha256),
          );
        }
        if (operation === "failure")
          return json(await service.fail(worker, id, leaseId));
      }
    }
    return json({ code: "NOT_FOUND" }, 404);
  } catch (e) {
    if (e instanceof WorkbenchServiceError)
      return json({ code: e.code }, e.status);
    if (e instanceof AccessError)
      return json(
        { code: e.code },
        e.code === "UNAUTHENTICATED"
          ? 401
          : e.code === "AUTH_UNAVAILABLE"
            ? 503
            : 403,
      );
    return json({ code: "STORAGE_UNAVAILABLE" }, 503);
  }
}
