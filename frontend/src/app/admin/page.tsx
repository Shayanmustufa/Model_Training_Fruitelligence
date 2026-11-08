import AuthShell from "@/components/auth/AuthShell";
import AdminHomePanel from "@/components/auth/AdminHomePanel";
import { adminPageAccess } from "@/lib/auth/admin-page";
export const dynamic = "force-dynamic";
export default async function AdminHome() {
  const denied = await adminPageAccess();
  return denied ?? <AuthShell wide><AdminHomePanel /></AuthShell>;
}
