import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { operationStore, publicTraceToken } from "@/lib/operations/postgres";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fruitelligence package trace", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function TracePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (process.env.OPERATIONS_LIVE !== "1" || !publicTraceToken.test(token)) notFound();
  const trace = await operationStore(getDb()).publicTrace(token);
  if (!trace) notFound();
  return <main className="mx-auto my-12 w-[min(92%,36rem)] space-y-5 rounded-2xl border bg-white p-8">
    <h1 className="text-3xl font-bold">Package trace</h1>
    <p>Package <strong>{trace.serial}</strong></p>
    {trace.status === "recalled" ? <p role="alert" className="rounded-lg bg-red-100 p-3 text-red-900">This package has been recalled. Contact the supplier for instructions.</p>
      : trace.status === "returned" ? <p className="rounded-lg bg-amber-100 p-3">This package has been returned to the warehouse.</p>
      : <dl className="grid grid-cols-2 gap-3">
        <dt>Shipment status</dt><dd className="capitalize">{trace.status}</dd>
        <dt>Processed lots</dt><dd>{"lots" in trace ? trace.lots.join(", ") : trace.lot}</dd>
        <dt>Net weight</dt><dd>{trace.grams / 1000} kg</dd>
        <dt>Harvest dates</dt><dd>{trace.harvestDates.join(", ")}</dd>
        {!!trace.varieties?.length && <><dt>Varieties</dt><dd>{trace.varieties.join(", ")}</dd></>}
        {trace.packedOn && <><dt>Packed on</dt><dd>{trace.packedOn}</dd></>}
        {trace.bestBefore && <><dt>Best before</dt><dd>{trace.bestBefore}</dd></>}
      </dl>}
  </main>;
}
