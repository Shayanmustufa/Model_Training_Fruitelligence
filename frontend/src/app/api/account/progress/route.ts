import { getDb } from "@/lib/db";
import { accountProgress, progressPagination } from "@/lib/auth/progress-service";
import { failure, json } from "@/lib/auth/route-utils";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try { return json(await accountProgress(getDb(), request.headers, progressPagination(new URL(request.url).searchParams))); }
  catch (error) { return failure(error); }
}
