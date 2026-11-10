import { PRIVATE_HEADERS } from "@/lib/auth/http";

export const dynamic = "force-dynamic";
function unavailable() { return Response.json({ code: "PUBLIC_AUTH_DISABLED" }, { status: 404, headers: PRIVATE_HEADERS }); }
export { unavailable as GET, unavailable as POST, unavailable as DELETE };
