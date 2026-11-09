import { deleteAdminRecord, readVisitorDetail } from "@/lib/admin/data";
import { adminFailure, validDeleteBody } from "@/lib/admin/route";
import { body, json } from "@/lib/auth/route-utils";
import { getAdminAccess } from "@/lib/auth/access";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  try { return json(await readVisitorDetail(request.headers, (await context.params).id)); }
  catch (error) { return adminFailure(error); }
}
export async function DELETE(request: Request, context: Context) {
  try {
    await getAdminAccess(request.headers);
    const input = await body(request);
    if (!validDeleteBody(input)) return json({ code: "CONFIRM_REQUIRED" }, 400);
    return json(await deleteAdminRecord(request.headers, "visitors", (await context.params).id));
  } catch (error) { return adminFailure(error); }
}
