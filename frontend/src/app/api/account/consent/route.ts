import { getDb } from "@/lib/db";
import { renewConsent, withdrawConsent } from "@/lib/auth/account-service";
import { STORAGE_POLICY_VERSION } from "@/lib/auth/policy";
import { body, failure, json } from "@/lib/auth/route-utils";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const input = await body(request);
    if (input.accepted !== true || input.policyVersion !== STORAGE_POLICY_VERSION) return json({ code: "STORAGE_CONSENT_REQUIRED" }, 400);
    await renewConsent(getDb(), request.headers, request.headers.get("cookie")?.match(/(?:^|;\s*)NEXT_LOCALE=(en|ur|ar)(?:;|$)/)?.[1]);
    return json({ hasStorageConsent: true });
  } catch (error) { return failure(error); }
}

export async function DELETE(request: Request) {
  try {
    const input = await body(request);
    if (input.password !== undefined && typeof input.password !== "string") return json({ code: "INVALID_PASSWORD" }, 400);
    await withdrawConsent(getDb(), request.headers, typeof input.password === "string" ? input.password : "");
    return json({ hasStorageConsent: false });
  } catch (error) { return failure(error); }
}
