"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, ChevronDown, MapPin, PackageCheck, Play, Route, Sprout, Truck, type LucideIcon } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { boundaryCrossings, zoneInterior } from "@/lib/operations/geofencing-map";
import type { ShipmentTrace } from "@/lib/operations/geofencing";
import type { Position } from "@/lib/operations/workflow";
import styles from "./geofencing.module.css";

const Map = dynamic(() => import("./GeofenceMap"), { ssr: false });
type Step = { title: string; place: string; date?: string; zone?: string; point: Position; progress?: number; Icon: LucideIcon };

export default function GeofencingTrace({ trace }: { trace: ShipmentTrace }) {
  const t = useTranslations("geofencing");
  const locale = useLocale();
  const format = useFormatter();
  const zones = useMemo(() => [trace.farm, trace.block, trace.warehouse], [trace]);
  const orchard = useMemo(() => zoneInterior(trace.block), [trace.block]);
  const warehouse = useMemo(() => zoneInterior(trace.warehouse), [trace.warehouse]);
  const farm = useMemo(() => zoneInterior(trace.farm), [trace.farm]);
  const path = useMemo(() => trace.simulation ?? [orchard, warehouse], [trace.simulation, orchard, warehouse]);
  const events = useMemo(() => boundaryCrossings(zones, path).reverse(), [zones, path]);
  const country = new Intl.DisplayNames([locale], { type: "region" }).of(trace.destination) ?? trace.destination;
  const steps: Step[] = [
    { title: t("dispatched"), place: country, date: trace.dispatchedAt, zone: trace.warehouse.id, point: warehouse, Icon: Truck },
    { title: t("packed"), place: trace.warehouse.name, date: trace.warehouseAt, zone: trace.warehouse.id, point: warehouse, Icon: PackageCheck },
    { title: t("simulationStartReverse"), place: "", point: path.at(-1)!, progress: path.length - 1, Icon: Route },
    ...events.map(event => ({
      title: t(event.entered ? "zoneEntered" : "zoneExited", { name: zones.find(zone => zone.id === event.zoneId)?.name ?? "" }),
      place: t("simulatedEvent"), point: event.point, progress: event.segment + event.fraction, Icon: Route,
    })),
    { title: t("simulationEndReverse"), place: "", point: path[0], progress: 0, Icon: Route },
    { title: t("harvested"), place: trace.block.name, date: trace.harvestedAt, zone: trace.block.id, point: orchard, Icon: MapPin },
    { title: t("approved"), place: trace.farm.name, date: trace.approvedAt, zone: trace.farm.id, point: farm, Icon: Sprout },
    { title: t("cultivationReport"), place: trace.block.name, date: trace.submittedAt, zone: trace.block.id, point: orchard, Icon: Sprout },
  ];
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [track, setTrack] = useState<Position[]>();
  const active = steps[current];

  function choose(index: number) {
    const next = steps[index];
    const from = active.progress;
    const to = next.progress;
    if (index === current + 1 && from !== undefined && to !== undefined) {
      const between = path.slice(Math.floor(to) + 1, Math.ceil(from)).reverse();
      setTrack([...between, next.point]);
    } else setTrack(undefined);
    setCurrent(index);
  }

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (current < steps.length - 1) choose(current + 1);
      else setPlaying(false);
    }, 1350);
    return () => window.clearTimeout(timer);
  });

  return <main className={styles.workspace}>
    <header className={styles.header}>
      <div><Link href="/operations-preview" className={styles.back}><ArrowLeft size={16} />{t("title")}</Link>
        <h1>{trace.variety} · {trace.fruit}</h1>
        <p>{t("packedSummary", { count: trace.packages, mass: format.number(trace.grams / 1000, { style: "unit", unit: "kilogram" }), label: trace.label })}</p>
      </div>
      <button type="button" className={styles.primary} onClick={() => {
        if (!playing && current === steps.length - 1) choose(0);
        setPlaying(!playing);
      }}>
        <Play size={17} />{t(playing ? "pauseJourney" : "playJourney")}
      </button>
    </header>
    <div className={styles.mapLayout} style={{ marginTop: "1rem" }}>
      <section className={styles.mapPanel}>
        <div className={styles.mapHeader}><h2>{t("journeyMap")}</h2></div>
        <Map zones={zones} simulationPath={path} playPoint={active.point} playTrack={track} focused={active.zone} label={t("journeyMap")}
          tileFallbackLabel={t("mapTilesFallback")} tileUnavailableLabel={t("mapTilesUnavailable")} retryTilesLabel={t("retryMapTiles")} />
        <p className={styles.legend}>{t(trace.simulation ? "recordedSimulation" : "sampleSimulation")}</p>
      </section>
      <section className={styles.panel}>
        <h2>{t("traceJourney")}</h2>
        <p className={styles.muted} aria-live="polite">{active.title}</p>
        <ol className={styles.timeline}>{steps.map(({ title, place, date, Icon }, index) =>
          <li key={index}><button aria-current={index === current ? "step" : undefined} onClick={() => { setPlaying(false); choose(index); }}>
            <Icon size={21} /><span><strong>{title}</strong>{place}{date && <small>{format.dateTime(new Date(date), { dateStyle: "medium", timeZone: "UTC" })}</small>}</span>
          </button></li>)}</ol>
        {current < steps.length - 1 && <button className={styles.secondary} onClick={() => { setPlaying(false); choose(current + 1); }}>
          <ChevronDown size={18} />{t("previousStage")}
        </button>}
      </section>
    </div>
  </main>;
}
