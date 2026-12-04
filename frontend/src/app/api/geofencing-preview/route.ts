import { calendarDay, FenceError, fenceRequest } from "@/lib/operations/geofencing";
import { isGeofencingPreview, isPublicGeofencingPreview, readFence, writeFence } from "@/lib/operations/geofencing-store";

export async function GET(request: Request) {
  if (!isGeofencingPreview(request.headers.get("host")) || isPublicGeofencingPreview()) return new Response(null, { status: 404 });
  return Response.json({ state: await readFence(), today: calendarDay() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const host = request.headers.get("host");
  if (!isGeofencingPreview(host) || isPublicGeofencingPreview()) return new Response(null, { status: 404 });
  const origin = request.headers.get("origin");
  if (origin !== "http://" + host && origin !== "https://" + host) return new Response(null, { status: 403 });
  const input = fenceRequest.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ error: "invalidForm" }, { status: 400 });
  try {
    return Response.json({ state: await writeFence(input.data), today: calendarDay() });
  } catch (error) {
    if (!(error instanceof FenceError)) throw error;
    return Response.json({ error: error.message }, { status: error.message === "revisionConflict" ? 409 : 422 });
  }
}
