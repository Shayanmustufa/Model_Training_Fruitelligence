import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AccessError } from "@/lib/auth/policy";
import { getDb } from "@/lib/db";
import { operationStore } from "@/lib/operations/postgres";
import { workforceIdentity } from "@/lib/operations/workforce";

export const dynamic = "force-dynamic";

export default async function WorkforceSites() {
  if (process.env.OPERATIONS_LIVE !== "1") notFound();
  try {
    const userId = await workforceIdentity(await headers());
    const sites = await operationStore(getDb()).sites(userId);
    return <main className="mx-auto my-10 w-[min(92%,54rem)] space-y-5">
      <Link className="underline" href="/account">Your account</Link>
      <h1 className="text-3xl font-bold">Farm operations</h1>
      {sites.length ? <ul className="space-y-3">{sites.map(site => <li key={site.id}><Link className="underline" href={`/operations/${site.id}`}>{site.name}</Link></li>)}</ul>
        : <p>No operation sites are assigned to this account.</p>}
    </main>;
  } catch (error) {
    if (error instanceof AccessError && error.code === "UNAUTHENTICATED") redirect("/login?next=/operations");
    if (error instanceof AccessError && error.code === "ADMIN_FORBIDDEN") redirect("/admin/operations");
    throw error;
  }
}
