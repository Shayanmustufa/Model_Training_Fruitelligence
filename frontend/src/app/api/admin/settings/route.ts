import { readSettings, updateSettings } from "@/lib/auth/admin-service";
import { body, failure, json } from "@/lib/auth/route-utils";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try { return json(await readSettings(request.headers)); }
  catch (error) { return failure(error); }
}

export async function PATCH(request: Request) {
  try {
    const input = await body(request);
    if (typeof input.requireVisitorLogin !== "boolean" || Object.keys(input).length !== 1) return json({ code: "INVALID_REQUEST" }, 400);
    return json(await updateSettings(request.headers, input.requireVisitorLogin));
  } catch (error) { return failure(error); }
}
