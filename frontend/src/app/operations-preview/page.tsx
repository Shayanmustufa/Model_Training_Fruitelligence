import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import OperationsPreview from "@/components/operations/OperationsPreview";
import GeofencingWorkspace from "@/components/operations/GeofencingWorkspace";
import { isGeofencingPreview, isPublicGeofencingPreview } from "@/lib/operations/geofencing-store";

export default async function OperationsPreviewPage({ searchParams }: {
  searchParams: Promise<{ box?: string; consignment?: string; view?: string }>;
}) {
  if (!isGeofencingPreview((await headers()).get("host"))) notFound();
  const { box, consignment, view } = await searchParams;
  if (box === "fast-box") redirect("/fast-box-trace.html");
  if (box || consignment !== undefined) return <OperationsPreview />;
  return <GeofencingWorkspace publicDemo={isPublicGeofencingPreview()} initialView={view === "dashboard" || view === "assistant" ? view : undefined} />;
}
