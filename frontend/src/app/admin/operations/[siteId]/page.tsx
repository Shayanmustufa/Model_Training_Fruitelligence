import { notFound } from "next/navigation";
import { adminPageContext } from "@/lib/auth/admin-page";
import { getDb } from "@/lib/db";
import { operationSiteId } from "@/lib/operations/live-contract";
import { OperationsError, operationStore } from "@/lib/operations/postgres";
import OperationsPreview from "@/components/operations/OperationsPreview";

export const dynamic = "force-dynamic";

export default async function OperationsSite({ params }: { params: Promise<{ siteId: string }> }) {
  if (process.env.OPERATIONS_LIVE !== "1") notFound();
  const { denied, ownerId } = await adminPageContext();
  if (denied || !ownerId) return denied;
  const id = operationSiteId.safeParse((await params).siteId);
  if (!id.success) notFound();
  try {
    const site = await operationStore(getDb()).read(ownerId, id.data);
    return <OperationsPreview live={site} />;
  } catch (error) {
    if (error instanceof OperationsError && error.status === 403) notFound();
    throw error;
  }
}
