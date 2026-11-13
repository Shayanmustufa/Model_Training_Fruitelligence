import { timingSafeEqual } from "node:crypto";
import { json } from "@/lib/auth/route-utils";
import { purgeInactiveVisitors } from "@/lib/collection/service";
import { workbenchService } from "@/lib/model-workbench/runtime";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const bearer = request.headers.get("authorization")?.replace(/^Bearer /iu, "");
  if (!secret || secret.length < 32 || !bearer) return false;
  const expected = Buffer.from(secret);
  const actual = Buffer.from(bearer);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function GET(request: Request) {
  if (!authorized(request)) return json({ code: "UNAUTHENTICATED" }, 401);
  try {
    let deleted = 0;
    for (let page = 0; page < 10; page++) {
      const count = await purgeInactiveVisitors(new Date(), 500);
      deleted += count;
      if (count < 500) break;
    }
    const workbench = await workbenchService().cleanup();
    return json({ deleted, workbenchPayloadsPurged: workbench.purged });
  } catch { return json({ code: "STORAGE_UNAVAILABLE" }, 503); }
}
