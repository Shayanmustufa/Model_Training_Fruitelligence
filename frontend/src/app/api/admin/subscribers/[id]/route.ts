import { deleteAdminRecord } from "@/lib/admin/data";
import { adminFailure, validDeleteBody } from "@/lib/admin/route";
import { body, json } from "@/lib/auth/route-utils";
import { getAdminAccess } from "@/lib/auth/access";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
export async function DELETE(request: Request, context: Context) {
  try {
    await getAdminAccess(request.headers);
    const input = await body(request);
    if (!validDeleteBody(input)) return json({ code: "CONFIRM_REQUIRED" }, 400);
    return json(await deleteAdminRecord(request.headers, "subscribers", (await context.params).id));
  } catch (error) { return adminFailure(error); }
}
