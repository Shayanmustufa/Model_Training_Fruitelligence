import AdminPortal from "@/components/admin/AdminPortal";
import { adminPageAccess } from "@/lib/auth/admin-page";
export const dynamic = "force-dynamic";
export default async function AdminHome() {
  const denied = await adminPageAccess();
  if (denied) return denied;
  return <AdminPortal />;
}
