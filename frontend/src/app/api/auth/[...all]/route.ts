import { getAuth } from "@/lib/auth/server";
import { assertSameOrigin, PRIVATE_HEADERS, stripSessionSecrets } from "@/lib/auth/http";
import { isAllowedAuthEndpoint } from "@/lib/auth/endpoints";
import { AccessError } from "@/lib/auth/policy";

export const dynamic = "force-dynamic";

async function handle(request: Request) {
  const path = new URL(request.url).pathname.slice("/api/auth".length);
  if (!isAllowedAuthEndpoint(path)) return Response.json({ code: "PUBLIC_AUTH_DISABLED" }, { status: 404, headers: PRIVATE_HEADERS });
  try {
    if (request.method === "POST") assertSameOrigin(request, process.env.BETTER_AUTH_URL ?? "");
    if (request.method === "POST" && Number(request.headers.get("content-length") || 0) > 16_384) {
      return Response.json({ code: "REQUEST_TOO_LARGE" }, { status: 413, headers: PRIVATE_HEADERS });
    }
    const response = await getAuth().handler(request);
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", PRIVATE_HEADERS["Cache-Control"]);
    headers.set("Vary", "Cookie");
    // Better Auth redirects can carry a JSON content type with an empty body.
    // Preserve status, Location and cookies rather than parsing that body.
    if ((response.status >= 300 && response.status < 400) || !headers.get("content-type")?.includes("application/json")) return new Response(response.body, { status: response.status, headers });
    const body = await response.json();
    headers.delete("content-length");
    return new Response(JSON.stringify(stripSessionSecrets(body)), { status: response.status, headers });
  } catch (error) {
    if (error instanceof AccessError) return Response.json({ code: "FORBIDDEN" }, { status: 403, headers: PRIVATE_HEADERS });
    return Response.json({ code: "AUTH_UNAVAILABLE" }, { status: 503, headers: PRIVATE_HEADERS });
  }
}

export { handle as GET, handle as POST };
