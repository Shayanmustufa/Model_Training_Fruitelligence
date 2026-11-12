import { getDb } from "@/lib/db";
import { accountSummary, deleteAccount } from "@/lib/auth/account-service";
import { body, failure, json } from "@/lib/auth/route-utils";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try { return json(await accountSummary(getDb(), request.headers)); }
  catch (error) { return failure(error); }
}

export async function DELETE(request: Request) {
  try {
    const input = await body(request);
    if (input.password !== undefined && typeof input.password !== "string") return json({ code: "INVALID_PASSWORD" }, 400);
    await deleteAccount(getDb(), request.headers, typeof input.password === "string" ? input.password : "");
    return json({ deleted: true });
  } catch (error) { return failure(error); }
}
