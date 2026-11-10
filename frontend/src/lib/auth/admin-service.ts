import { getAdminAccess } from "./access";

export async function readSettings(headers: Headers) {
  await getAdminAccess(headers);
  return { requireVisitorLogin: false, publicAuthenticationEnabled: false };
}
