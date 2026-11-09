import { readOverview } from "@/lib/admin/data";
import { adminFailure } from "@/lib/admin/route";
import { json } from "@/lib/auth/route-utils";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try { return json(await readOverview(request.headers, request.url)); }
  catch (error) { return adminFailure(error); }
}
