import "server-only";
import { getDb } from "../db";
import { createAuth, type Auth } from "./config";
import { assertAuthEmailConfigured, scheduleAuthEmail } from "./email";

let instance: Auth | undefined;

export function getAuth(): Auth {
  if (instance) return instance;
  const baseURL = process.env.BETTER_AUTH_URL;
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!baseURL || !secret) throw new Error("BETTER_AUTH_URL and BETTER_AUTH_SECRET are required for authentication.");
  instance = createAuth({
    db: getDb(), baseURL, secret,
    production: new URL(baseURL).protocol === "https:",
    sendMail: scheduleAuthEmail,
    ensureEmailConfigured: assertAuthEmailConfigured,
  });
  return instance;
}
