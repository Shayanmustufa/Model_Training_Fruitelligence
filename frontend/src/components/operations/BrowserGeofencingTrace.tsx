"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { traceShipment, type ShipmentTrace } from "@/lib/operations/geofencing";
import { readBrowserFence } from "@/lib/operations/geofencing-browser";
import GeofencingTrace from "./GeofencingTrace";

export default function BrowserGeofencingTrace({ token }: { token: string }) {
  const t = useTranslations("geofencing");
  const [trace, setTrace] = useState<ShipmentTrace | null>();
  useEffect(() => { setTrace(traceShipment(readBrowserFence(), token)); }, [token]);
  if (trace === undefined) return null;
  if (!trace) return <main><p>{t("browserOnlyTrace")}</p><Link href="/operations-preview">{t("title")}</Link></main>;
  return <GeofencingTrace trace={trace} />;
}
