import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import OperationsPreview from "@/components/operations/OperationsPreview";
import { AccessError } from "@/lib/auth/policy";
import { getDb } from "@/lib/db";
import { operationSiteId } from "@/lib/operations/live-contract";
import { OperationsError, operationStore } from "@/lib/operations/postgres";
import { workforceIdentity } from "@/lib/operations/workforce";

export const dynamic = "force-dynamic";

export default async function WorkforceSite({ params }: { params: Promise<{ siteId: string }> }) {
  if (process.env.OPERATIONS_LIVE !== "1") notFound();
  const id = operationSiteId.safeParse((await params).siteId);
  if (!id.success) notFound();
  try {
    const userId = await workforceIdentity(await headers());
    const site = await operationStore(getDb()).read(userId, id.data);
    return <OperationsPreview live={site} workforce />;
  } catch (error) {
    if (error instanceof AccessError && error.code === "UNAUTHENTICATED") redirect(`/login?next=/operations/${id.data}`);
    if (error instanceof AccessError && error.code === "ADMIN_FORBIDDEN") redirect("/admin/operations");
    if (error instanceof OperationsError && error.status === 403) notFound();
    throw error;
  }
}
