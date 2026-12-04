import { headers } from "next/headers";
import { notFound } from "next/navigation";
import GeofencingTrace from "@/components/operations/GeofencingTrace";
import { traceShipment } from "@/lib/operations/geofencing";
import { isGeofencingPreview, readFence } from "@/lib/operations/geofencing-store";

export default async function PreviewTrace({ params }: { params: Promise<{ token: string }> }) {
  if (!isGeofencingPreview((await headers()).get("host"))) notFound();
  const { token } = await params;
  const trace = traceShipment(await readFence(), token);
  if (!trace) notFound();
  return <GeofencingTrace trace={trace} />;
}
