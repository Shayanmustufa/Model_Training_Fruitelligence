import { readSettings } from "@/lib/auth/admin-service";
import { body, failure, json } from "@/lib/auth/route-utils";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try { return json(await readSettings(request.headers)); }
  catch (error) { return failure(error); }
}

export async function PATCH(request: Request) {
  try {
    await body(request);
    await readSettings(request.headers);
    return json({ code: "PUBLIC_AUTH_DISABLED" }, 403);
  } catch (error) { return failure(error); }
}
