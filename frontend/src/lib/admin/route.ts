import { failure, json } from "@/lib/auth/route-utils";
import { AdminDataError } from "./data";

export function adminFailure(error: unknown) {
  if (error instanceof AdminDataError) return json({ code: error.code }, error.status);
  return failure(error);
}

export function validDeleteBody(value: Record<string, unknown>) {
  return value.confirm === true && Object.keys(value).length === 1;
}
