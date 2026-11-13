import { handleWorkbench } from "@/lib/model-workbench/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

type Context = { params: Promise<{ path: string[] }> };
async function handle(request: Request, context: Context) {
  return handleWorkbench(request, (await context.params).path, true);
}
export { handle as GET, handle as POST };
