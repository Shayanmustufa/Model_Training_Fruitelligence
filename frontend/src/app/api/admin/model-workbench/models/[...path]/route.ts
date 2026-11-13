import { handleCandidate } from "@/lib/model-workbench/candidate-http";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
type Context = { params: Promise<{ path: string[] }> };
async function handle(request: Request, context: Context) { return handleCandidate(request, (await context.params).path); }
export { handle as GET, handle as POST, handle as PUT };
