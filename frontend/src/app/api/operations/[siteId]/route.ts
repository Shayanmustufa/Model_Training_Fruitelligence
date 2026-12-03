import { operationsHandlers } from "@/lib/operations/http";
import { workforceIdentity } from "@/lib/operations/workforce";

const handlers = operationsHandlers(workforceIdentity);
export const GET = handlers.GET;
export const POST = handlers.POST;
