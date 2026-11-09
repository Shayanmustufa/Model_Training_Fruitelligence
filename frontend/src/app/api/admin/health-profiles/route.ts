import { listAdminData } from "@/lib/admin/data";
import { adminFailure } from "@/lib/admin/route";
import { json } from "@/lib/auth/route-utils";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try { return json(await listAdminData(request.headers, "health-profiles", request.url)); }
  catch (error) { return adminFailure(error); }
}
