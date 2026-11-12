import { getDb } from "@/lib/db";
import { changeAccountPassword } from "@/lib/auth/password-service";
import { body, failure, json } from "@/lib/auth/route-utils";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const input = await body(request);
    const cookies = await changeAccountPassword(getDb(), request.headers, input.currentPassword, input.newPassword);
    // Do not forward Better Auth's internal user/email/token response.
    const response = json({ changed: true });
    for (const cookie of cookies) response.headers.append("set-cookie", cookie);
    return response;
  } catch (error) { return failure(error); }
}
