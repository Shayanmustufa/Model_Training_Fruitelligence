import type { AuthDatabase } from "./config";
import { AccountError, checkPassword, ownedAccount } from "./account-service";
import { MIN_PASSWORD_LENGTH } from "./policy";
import { getAuth } from "./server";

export async function changeAccountPassword(db: AuthDatabase, headers: Headers, currentPassword: unknown, newPassword: unknown) {
  const current = await ownedAccount(headers);
  if (typeof currentPassword !== "string" || typeof newPassword !== "string" || newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > 128) {
    throw new AccountError("INVALID_PASSWORD");
  }
  // Apply the same bounded confirmation throttle used for withdrawal/deletion.
  await checkPassword(db, current.user.id, currentPassword);
  // Better Auth hashes the password, revokes every prior session atomically,
  // and issues the replacement HTTP-only cookie for this browser.
  const response = await getAuth().api.changePassword({
    headers, body: { currentPassword, newPassword, revokeOtherSessions: true }, asResponse: true,
  });
  if (!response.ok) throw new AccountError("INVALID_PASSWORD", response.status === 429 ? 429 : 400);
  return response.headers.getSetCookie();
}
