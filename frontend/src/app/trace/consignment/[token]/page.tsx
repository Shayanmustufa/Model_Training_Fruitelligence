import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { operationStore, publicTraceToken } from "@/lib/operations/postgres";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fruitelligence consignment trace", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ConsignmentTrace({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (process.env.OPERATIONS_LIVE !== "1" || !publicTraceToken.test(token)) notFound();
  const trace = await operationStore(getDb()).publicConsignment(token);
  if (!trace) notFound();
  return <main className="mx-auto my-12 w-[min(92%,36rem)] space-y-5 rounded-2xl border bg-white p-8">
    <h1 className="text-3xl font-bold">Consignment trace</h1>
    <p>Consignment <strong>{trace.consignmentId}</strong></p>
    {trace.recalled > 0 && <p role="alert" className="rounded-lg bg-red-100 p-3 text-red-900">
      {trace.recalled} package{trace.recalled === 1 ? " has" : "s have"} been recalled. Contact the supplier for instructions.
    </p>}
    <dl className="grid grid-cols-2 gap-3">
      <dt>Status</dt><dd className="capitalize">{trace.status}</dd>
      <dt>Packages</dt><dd>{trace.packages}</dd>
      <dt>Returned packages</dt><dd>{trace.returned}</dd>
      <dt>Original net weight</dt><dd>{trace.grams / 1000} kg</dd>
      <dt>Harvest dates</dt><dd>{trace.harvestDates.join(", ")}</dd>
    </dl>
  </main>;
}
