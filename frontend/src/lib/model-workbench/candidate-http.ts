import "server-only";
import { getAdminAccess } from "@/lib/auth/access";
import { AccessError } from "@/lib/auth/policy";
import { assertSameOrigin } from "@/lib/auth/http";
import { workbenchService } from "./runtime";
import { WorkbenchServiceError } from "./contracts";
import { CANDIDATE_CHUNK_BYTES, CANDIDATE_IMAGE_BYTES, candidateUuid, parseCandidateArtifact } from "./candidate-contract";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie, Authorization", "X-Content-Type-Options": "nosniff" };
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers });
const fail = (code = "INVALID_REQUEST", status = 400): never => { throw new WorkbenchServiceError(code, status); };
export function candidateConfig(env: NodeJS.ProcessEnv = process.env) {
  let url: URL;
  try { url = new URL(env.WORKBENCH_CANDIDATE_URL ?? "http://127.0.0.1:8001"); } catch { return fail("CANDIDATE_UNAVAILABLE", 503); }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const token = env.WORKBENCH_CANDIDATE_TOKEN;
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/" || (url.protocol !== "https:" && !(loopback && url.protocol === "http:")) || !token || !/^[^\s]{32,256}$/.test(token)) return fail("CANDIDATE_UNAVAILABLE", 503);
  return { origin: url.origin, token };
}
async function bytes(request: Request, limit: number) {
  const reader = request.body?.getReader();
  const parts: Uint8Array[] = []; let size = 0;
  if (!reader) return Buffer.alloc(0);
  try { while (true) { const next = await reader.read(); if (next.done) break; size += next.value.byteLength; if (size > limit) { await reader.cancel(); return fail("REQUEST_TOO_LARGE", 413); } parts.push(next.value); } } finally { reader.releaseLock(); }
  return Buffer.concat(parts);
}
export async function handleCandidate(request: Request, path: string[], dependencies = { access: getAdminAccess, service: workbenchService, fetch: fetch, config: candidateConfig }) {
  try {
    const access = await dependencies.access(request.headers);
    if (request.method !== "GET") assertSameOrigin(request, process.env.BETTER_AUTH_URL ?? "http://localhost:3000");
    const [id, operation, importId, action, index] = path;
    if (!candidateUuid(id)) return fail();
    const service = dependencies.service();
    const owner = access.session.user.id;
    const binding = await service.receivedManifest(owner, id);
    let body: BodyInit | undefined; let contentType = "application/json";
    let suffix: string; let audit: "import" | "classify" | undefined;
    if (path.length === 2 && operation === "model" && request.method === "GET") suffix = "/model";
    else if (path.length === 2 && operation === "imports" && request.method === "POST") {
      const raw = await bytes(request, 32 * 1024);
      let input: unknown; try { input = JSON.parse(raw.toString("utf8")); } catch { return fail("INVALID_ARTIFACT"); }
      let artifact; try { artifact = parseCandidateArtifact(input, binding); } catch { return fail("INVALID_ARTIFACT"); }
      body = JSON.stringify({ artifact, binding }); suffix = "/imports";
    } else if (operation === "imports" && candidateUuid(importId) && path.length === 5 && action === "chunks" && /^\d{1,3}$/.test(index) && Number(index) < 128 && request.method === "PUT") {
      body = new Uint8Array(await bytes(request, CANDIDATE_CHUNK_BYTES)); if (!body.byteLength) return fail(); contentType = "application/octet-stream"; suffix = `/imports/${importId}/chunks/${Number(index)}`;
    } else if (operation === "imports" && candidateUuid(importId) && path.length === 4 && ["finalize","discard"].includes(action) && request.method === "POST") {
      await bytes(request, 128); body = "{}"; suffix = `/imports/${importId}/${action}`; if (action === "finalize") audit = "import";
    } else if (path.length === 2 && operation === "classify" && request.method === "POST") {
      const params = new URL(request.url).searchParams; const modelId = params.get("modelId"); if (!candidateUuid(modelId) || [...params.keys()].some(k => k !== "modelId")) return fail();
      contentType = request.headers.get("content-type") ?? ""; if (!["image/jpeg","image/png","image/webp"].includes(contentType)) return fail("INVALID_IMAGE");
      body = new Uint8Array(await bytes(request, CANDIDATE_IMAGE_BYTES)); if (!body.byteLength) return fail("INVALID_IMAGE"); suffix = `/classify?modelId=${modelId}`; audit = "classify";
    } else return reply({ code: "NOT_FOUND" }, 404);
    const config = dependencies.config();
    const upstream = await dependencies.fetch(`${config.origin}/workbench/${id}${suffix}`, { method: request.method, headers: { "Authorization": `Bearer ${config.token}`, "Content-Type": contentType }, body, redirect: "error", signal: AbortSignal.timeout(60000), cache: "no-store" });
    const data = await upstream.json();
    if (!upstream.ok) return reply({ code: typeof data.code === "string" && /^[a-zA-Z_]{1,64}$/.test(data.code) ? data.code.toUpperCase() : "CANDIDATE_UNAVAILABLE" }, upstream.status);
    if (operation === "model" || (operation === "imports" && action === "finalize")) {
      if (!["awaiting_model", "model_ready", "model_invalid"].includes(data.state)) return fail("INVALID_RESPONSE", 502);
      if (data.model !== null) { try { parseCandidateArtifact(data.model, binding); } catch { return fail("INVALID_RESPONSE", 502); } }
      if (data.state === "model_ready" && !data.model) return fail("INVALID_RESPONSE", 502);
    }
    if (operation === "classify") {
      const requested = new URL(request.url).searchParams.get("modelId");
      if (data.modelId !== requested || data.submissionId !== id || data.revision !== binding.revision || !Array.isArray(data.probabilities) || data.probabilities.length !== binding.classes.length) return fail("INVALID_RESPONSE", 502);
      if (data.probabilities.some((p: {id: string; name: string; probability: number}, i: number) => p.id !== binding.classes[i].id || p.name !== binding.classes[i].name || typeof p.probability !== "number" || !Number.isFinite(p.probability) || p.probability < 0 || p.probability > 1)) return fail("INVALID_RESPONSE", 502);
      const predicted = data.probabilities.find((p: {id: string}) => p.id === data.prediction?.id);
      if (!predicted || predicted.name !== data.prediction.name || predicted.probability !== data.prediction.confidence || Math.abs(data.probabilities.reduce((sum: number, p: {probability: number}) => sum + p.probability, 0) - 1) > 0.001) return fail("INVALID_RESPONSE", 502);
    }
    if (upstream.ok && audit) await service.auditCandidate(owner, id, audit);
    return reply(data, upstream.status);
  } catch (error) {
    if (error instanceof WorkbenchServiceError) return reply({ code: error.code }, error.status);
    if (error instanceof AccessError) return reply({ code: error.code }, error.code === "UNAUTHENTICATED" ? 401 : error.code === "AUTH_UNAVAILABLE" ? 503 : 403);
    return reply({ code: "CANDIDATE_UNAVAILABLE" }, 503);
  }
}
