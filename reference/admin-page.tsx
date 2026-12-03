import Link from "next/link";
import AdminPortal from "@/components/admin/AdminPortal";
import { adminPageContext } from "@/lib/auth/admin-page";
export const dynamic = "force-dynamic";
export default async function AdminHome() {
  const { denied, ownerId } = await adminPageContext();
  if (denied || !ownerId) return denied;
  return <>
    {process.env.OPERATIONS_LIVE === "1" && <div className="px-6 py-3"><Link className="font-semibold underline" href="/admin/operations">Farm operations</Link></div>}
    <AdminPortal key={ownerId} ownerId={ownerId} />
  </>;
}
