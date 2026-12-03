import { getAdminAccess } from "@/lib/auth/access";
import { operationsHandlers } from "@/lib/operations/http";

const handlers = operationsHandlers(async headers => (await getAdminAccess(headers)).session.user.id);
export const GET = handlers.GET;
export const POST = handlers.POST;
