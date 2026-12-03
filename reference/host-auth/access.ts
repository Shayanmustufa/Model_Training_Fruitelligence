import "server-only";
import { getSessionCookie } from "better-auth/cookies";
import { getDb } from "../db";
import { getAuth } from "./server";
import { createAccessGuards } from "./access-core";
import { AccessError } from "./policy";

function guards() {
  try { return createAccessGuards({ db: getDb(), getAuth }); }
  catch { throw new AccessError("AUTH_UNAVAILABLE"); }
}

export function getCurrentAccount(headers: Headers) { return guards().getCurrentAccount(headers); }
export function getAdminAccess(headers: Headers) {
  if (!getSessionCookie(headers)) throw new AccessError("UNAUTHENTICATED");
  return guards().getAdminAccess(headers);
}
export async function requirePublicAccess(headers: Headers) {
  void headers;
  return { allowed: true as const };
}
