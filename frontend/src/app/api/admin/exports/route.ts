import { exportAdminData, exportDatasets } from "@/lib/admin/data";
import { adminFailure } from "@/lib/admin/route";
import { getAdminAccess } from "@/lib/auth/access";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    await getAdminAccess(request.headers);
    const dataset = new URL(request.url).searchParams.get("dataset");
    if (!exportDatasets.some((value) => value === dataset)) return Response.json({ code: "INVALID_REQUEST" }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
    const csv = await exportAdminData(request.headers, dataset as typeof exportDatasets[number], request.url);
    return new Response(csv, { headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="fyp-${dataset}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) { return adminFailure(error); }
}
