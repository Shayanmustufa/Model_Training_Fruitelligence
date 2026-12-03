import Link from "next/link";
import { notFound } from "next/navigation";
import { adminPageContext } from "@/lib/auth/admin-page";
import { getDb } from "@/lib/db";
import { operationStore } from "@/lib/operations/postgres";

export const dynamic = "force-dynamic";

export default async function OperationsSites() {
  if (process.env.OPERATIONS_LIVE !== "1") notFound();
  const { denied, ownerId } = await adminPageContext();
  if (denied || !ownerId) return denied;
  const sites = await operationStore(getDb()).sites(ownerId);
  return <main className="mx-auto my-10 w-[min(92%,54rem)] space-y-5">
    <Link className="underline" href="/admin">Admin portal</Link>
    <h1 className="text-3xl font-bold">Farm operations</h1>
    {sites.length ? <ul className="space-y-3">{sites.map(site => <li key={site.id}><Link className="underline" href={`/admin/operations/${site.id}`}>{site.name}</Link></li>)}</ul>
      : <p>No operation sites are assigned to this account.</p>}
  </main>;
}
