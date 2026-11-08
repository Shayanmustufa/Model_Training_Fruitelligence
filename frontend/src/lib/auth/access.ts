import "server-only";
import { getDb } from "../db";
import { getAuth } from "./server";
import { createAccessGuards } from "./access-core";
import { AccessError } from "./policy";
import { isAdminMfaRequired } from "./mfa-policy";

function guards() {
  try { return createAccessGuards({ db: getDb(), getAuth, adminMfaRequired: isAdminMfaRequired() }); }
  catch { throw new AccessError("AUTH_UNAVAILABLE"); }
}

export function getCurrentAccount(headers: Headers) { return guards().getCurrentAccount(headers); }
export function getAdminAccess(headers: Headers) { return guards().getAdminAccess(headers); }
export async function requirePublicAccess(headers: Headers) {
  try { return await guards().requirePublicAccess(headers); }
  catch { return { allowed: false as const, reason: "unavailable" as const }; }
}
