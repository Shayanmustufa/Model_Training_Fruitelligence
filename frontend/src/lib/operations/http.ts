import { createHash } from "node:crypto";
import { assertSameOrigin } from "@/lib/auth/http";
import { failure, json } from "@/lib/auth/route-utils";
import { getDb } from "@/lib/db";
import { liveRequest, operationSiteId } from "@/lib/operations/live-contract";
import { OperationsError, operationStore, type DocumentUpload } from "@/lib/operations/postgres";
import { acceptsAttachment } from "@/lib/operations/workflow";

type Context = { params: Promise<{ siteId: string }> };
type Authorization = (headers: Headers) => Promise<string>;
const maxBytes = 48_000;

function errorResponse(error: unknown) {
  if (error instanceof OperationsError) return json({ code: error.code, message: error.message }, error.status);
  return failure(error);
}

async function authorize(request: Request, context: Context, identity: Authorization) {
  if (process.env.OPERATIONS_LIVE !== "1") throw new OperationsError("NOT_FOUND", 404);
  const userId = await identity(request.headers);
  const site = operationSiteId.safeParse((await context.params).siteId);
  if (!site.success) throw new OperationsError("INVALID_SITE", 400);
  return { userId, siteId: site.data };
}

export function operationsHandlers(identity: Authorization) {
  return {
    async GET(request: Request, context: Context) {
      try {
        const { userId, siteId } = await authorize(request, context, identity);
        const store = operationStore(getDb());
        const query = new URL(request.url).searchParams;
        if (query.has("audit")) {
          const cursor = query.get("before");
          if (cursor !== null && (!/^\d{1,10}$/.test(cursor) || Number(cursor) < 1 || Number(cursor) > 2_147_483_647))
            throw new OperationsError("INVALID_CURSOR", 400);
          return json(await store.audit(userId, siteId, cursor === null ? undefined : Number(cursor)));
        }
        const attachment = query.get("attachment");
        if (attachment === null) return json(await store.read(userId, siteId));
        if (!operationSiteId.safeParse(attachment).success) throw new OperationsError("INVALID_ATTACHMENT", 400);
        const file = await store.attachment(userId, siteId, attachment);
        if (!file) throw new OperationsError("NOT_FOUND", 404);
        const extension = file.mediaType === "application/pdf" ? "pdf" : file.mediaType === "image/png" ? "png" : "jpg";
        return new Response(new Uint8Array(file.bytes), { headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="document-${attachment}.${extension}"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
        } });
      } catch (error) { return errorResponse(error); }
    },
    async POST(request: Request, context: Context) {
      try {
        const { userId, siteId } = await authorize(request, context, identity);
        assertSameOrigin(request, process.env.BETTER_AUTH_URL ?? "");
        const metadata = request.headers.get("x-operations-command");
        const parsed = liveRequest.safeParse(metadata === null ?
          parseJson((await readBytes(request, maxBytes)).toString("utf8")) : parseMetadata(metadata));
        if (!parsed.success) throw new OperationsError("INVALID_COMMAND", 400);
        if (metadata !== null && !acceptsAttachment(parsed.data.input.type))
          throw new OperationsError("INVALID_ATTACHMENT", 400);
        const upload = metadata === null ? undefined : describeUpload(await readBytes(request, 2_097_152));
        return json(await operationStore(getDb()).run(userId, siteId, parsed.data, upload));
      } catch (error) { return errorResponse(error); }
    },
  };
}

function parseJson(text: string): unknown {
  try { return JSON.parse(text); }
  catch { throw new OperationsError("INVALID_COMMAND", 400); }
}

function parseMetadata(metadata: string) {
  if (metadata.length > 4096) throw new OperationsError("INVALID_COMMAND", 400);
  try { return parseJson(decodeURIComponent(metadata)); }
  catch { throw new OperationsError("INVALID_COMMAND", 400); }
}

function describeUpload(bytes: Buffer): DocumentUpload {
  const first = bytes.subarray(0, 8);
  const mediaType = first.subarray(0, 5).toString("ascii") === "%PDF-" ? "application/pdf" :
    first.equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? "image/png" :
    first[0] === 255 && first[1] === 216 && first[2] === 255 ? "image/jpeg" : undefined;
  if (!mediaType) throw new OperationsError("INVALID_ATTACHMENT", 415, "Upload a PDF, PNG or JPEG document.");
  return { bytes, mediaType, sha256: createHash("sha256").update(bytes).digest("hex") };
}

async function readBytes(request: Request, limit: number): Promise<Buffer> {
  if (!request.body) throw new OperationsError("INVALID_COMMAND", 400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new OperationsError("REQUEST_TOO_LARGE", 413);
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks, size);
  } finally { reader.releaseLock(); }
}
