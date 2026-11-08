import { body, failure, json } from "@/lib/auth/route-utils";
import { getProfile, saveProfile, withdrawGuestStorage } from "@/lib/collection/service";
import { CollectionError, readProfileInput } from "@/lib/collection/validation";

export const dynamic = "force-dynamic";

function fail(error: unknown) {
  if (error instanceof CollectionError) return json({ code: error.code }, error.status);
  return failure(error);
}

export async function GET(request: Request) {
  try { return json(await getProfile(request)); } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const value = await body(request); // 4 KiB cap and same-origin check.
    const input = readProfileInput(value);
    if (value.storage_consent !== true && value.storage_consent !== false) throw new CollectionError("STORAGE_CHOICE_REQUIRED");
    const result = await saveProfile(request, input, value.storage_consent);
    const response = json(result.data);
    if (result.setCookie) response.headers.append("Set-Cookie", result.setCookie);
    return response;
  } catch (error) { return fail(error); }
}

// Guest deletion is independent of account withdrawal, which remains at /api/account/consent.
export async function DELETE(request: Request) {
  try {
    await body(request);
    const expiredCookie = await withdrawGuestStorage(request);
    const response = json({ saved: false });
    response.headers.append("Set-Cookie", expiredCookie);
    return response;
  } catch (error) { return fail(error); }
}
