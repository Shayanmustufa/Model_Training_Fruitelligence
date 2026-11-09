import { headers } from "next/headers";
import AdminPortal from "@/components/admin/AdminPortal";
import { adminPageAccess } from "@/lib/auth/admin-page";
import { readSettings } from "@/lib/auth/admin-service";
export const dynamic = "force-dynamic";
export default async function AdminHome() {
  const denied = await adminPageAccess();
  if (denied) return denied;
  const settings = await readSettings(await headers());
  return <AdminPortal initialRequireLogin={settings.requireVisitorLogin} />;
}
