import { headers } from "next/headers";
import AuthShell from "@/components/auth/AuthShell";
import AdminSettingsPanel from "@/components/auth/AdminSettingsPanel";
import { adminPageAccess } from "@/lib/auth/admin-page";
import { readSettings } from "@/lib/auth/admin-service";
export const dynamic = "force-dynamic";
export default async function AdminSettings() {
  const denied = await adminPageAccess();
  if (denied) return denied;
  const settings = await readSettings(await headers());
  return <AuthShell wide><AdminSettingsPanel initialRequireLogin={settings.requireVisitorLogin} /></AuthShell>;
}
