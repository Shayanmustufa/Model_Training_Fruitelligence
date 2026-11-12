import AdminPortal from "@/components/admin/AdminPortal";
import { adminPageContext } from "@/lib/auth/admin-page";
export const dynamic = "force-dynamic";
export default async function AdminHome() {
  const { denied, ownerId } = await adminPageContext();
  if (denied || !ownerId) return denied;
  return <AdminPortal key={ownerId} ownerId={ownerId} />;
}
