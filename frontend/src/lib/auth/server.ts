import "server-only";
import { getDb } from "../db";
import { createAuth, type Auth } from "./config";
import { assertAuthEmailConfigured, scheduleAuthEmail } from "./email";
import { isAdminMfaRequired } from "./mfa-policy";

let instance: Auth | undefined;

export function getAuth(): Auth {
  if (instance) return instance;
  const baseURL = process.env.BETTER_AUTH_URL;
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!baseURL || !secret) throw new Error("BETTER_AUTH_URL and BETTER_AUTH_SECRET are required for authentication.");
  const adminMfaRequired = isAdminMfaRequired();
  if (adminMfaRequired) assertAuthEmailConfigured();
  instance = createAuth({
    db: getDb(), baseURL, secret,
    production: new URL(baseURL).protocol === "https:",
    sendMail: scheduleAuthEmail,
    ensureEmailConfigured: assertAuthEmailConfigured,
    adminMfaRequired,
    google: process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
      ? { clientId: process.env.GOOGLE_CLIENT_ID.trim(), clientSecret: process.env.GOOGLE_CLIENT_SECRET.trim() }
      : undefined,
  });
  return instance;
}
