import AuthShell from "@/components/auth/AuthShell";
import AdminSettingsPanel from "@/components/auth/AdminSettingsPanel";
import { adminPageAccess } from "@/lib/auth/admin-page";
export const dynamic = "force-dynamic";
export default async function AdminSettings() {
  const denied = await adminPageAccess();
  if (denied) return denied;
  return <AuthShell wide><AdminSettingsPanel /></AuthShell>;
}
