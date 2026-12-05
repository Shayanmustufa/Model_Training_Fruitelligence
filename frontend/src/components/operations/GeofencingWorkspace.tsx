"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Bell, ChevronRight, Layers3, LocateFixed, MapPinned, Maximize2, Minimize2, Package, PanelRight, Route, ScanLine, Sprout, Warehouse, LayoutDashboard, MessageCircle } from "lucide-react";
import QRCode from "qrcode";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import ThemeToggle from "@/components/layout/ThemeToggle";
import { calendarDay, destinations, dispatchFlags, farmers, fenceRequest, harvestTreatments, hasReportedRestrictionCoverage, reportedRestrictionEdition, reportedRestrictionFlags, reportedRestrictionSource, substanceCatalog, substanceName, transition, type Actor, type Crop, type FenceAction, type FenceState, type Role, type Zone, type ZoneKind } from "@/lib/operations/geofencing";
import { readBrowserFence, writeBrowserFence } from "@/lib/operations/geofencing-browser";
import { previewSupplyRecords } from "@/lib/operations/supply-view";
import SupplyDashboard from "./SupplyDashboard";
import OperationsAssistant from "./OperationsAssistant";
import { blockStatus, boundaryCrossings, includeSimulationPoint, zoneGeometryIssue, zoneInterior } from "@/lib/operations/geofencing-map";
import type { Boundary, Position } from "@/lib/operations/workflow";
import styles from "./geofencing.module.css";

const Map = dynamic(() => import("./GeofenceMap"), { ssr: false });
const endpoint = "/api/geofencing-preview";
const roles = ["supervisor", "farmer", "warehouse"] as const;
const kinds: ZoneKind[] = ["farm", "block", "warehouse"];
const inventoryStages = ["inventory", "warehouse", "packed", "dispatched", "cancelled"];
type Snapshot = { state: FenceState; today: string };
type Tab = "map" | "inbox" | "inventory" | "dashboard" | "assistant";
const read = (data: FormData, name: string) => String(data.get(name) ?? "").trim();

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className={styles.panel}><h2>{title}</h2>{children}</section>;
}

function TraceCode({ token, publicDemo = false }: { token: string; publicDemo?: boolean }) {
  const t = useTranslations("geofencing");
  const href = "/operations-preview/trace/" + token;
  const [qr, setQr] = useState("");
  useEffect(() => {
    let active = true;
    if (publicDemo) return;
    QRCode.toDataURL(new URL(href, location.origin).href, { width: 180, margin: 2 })
      .then(value => { if (active) setQr(value); }).catch(() => undefined);
    return () => { active = false; };
  }, [href, publicDemo]);
  return <div className={styles.traceCode}>
    {qr && !publicDemo && <img src={qr} width={132} height={132} alt={t("qrAlt")} />}
    {publicDemo && <span className={styles.muted}>{t("browserOnlyTrace")}</span>}
    <Link className={styles.secondary} href={href}>{t("openTrace")} <ChevronRight size={16} /></Link>
  </div>;
}

function DispatchForm({ crop, busy, run }: { crop: Crop; busy: boolean; run: (action: FenceAction) => void }) {
  const t = useTranslations("geofencing");
  const locale = useLocale();
  const countries = useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: "region" });
    return destinations.map(code => ({ code, name: names.of(code) ?? code }))
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [locale]);
  const [destination, setDestination] = useState("");
  const [cancel, setCancel] = useState(false);
  const treatments = harvestTreatments(crop);
  const flags = dispatchFlags(destination, treatments);
  const reported = reportedRestrictionFlags(destination, treatments);
  const held = Boolean(flags.length || reported.length);
  const coverage = hasReportedRestrictionCoverage(destination);
  return <form className={styles.form} onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    run({ type: "dispatch", cropId: crop.id, destination: destination as typeof destinations[number],
      consignee: read(data, "consignee"), carrier: read(data, "carrier") });
  }}>
    <label>{t("destination")}<select required value={destination} onChange={event => setDestination(event.target.value)}>
      <option value="">{t("chooseCountry")}</option>
      {countries.map(({ code, name }) => <option value={code} key={code}>{name}</option>)}
    </select></label>
    <label>{t("consignee")}<input name="consignee" required maxLength={120} /></label>
    <label>{t("carrier")}<input name="carrier" required maxLength={120} /></label>
    {flags.length > 0 && <div className={styles.warning} role="alert">
      <strong>{t("dispatchHeld")}</strong><p>{t("holdExplanation")}</p>
      <ul>{flags.map(rule => <li key={rule.id}>{substanceName(rule.id)} · <a href={rule.url} target="_blank" rel="noreferrer">{rule.standard}</a></li>)}</ul>
    </div>}
    {reported.length > 0 && <div className={styles.warning} role="alert">
      <strong>{t("reportedRestrictionHold")}</strong>
      <p>{t("reportedRestrictionExplanation")}</p>
      <ul>{reported.map(id => <li key={id}>{substanceName(id)}</li>)}</ul>
      <a href={reportedRestrictionSource} target="_blank" rel="noreferrer">{t("reportedRestrictionSource", { edition: reportedRestrictionEdition })}</a>
    </div>}
    {destination && !held && <p className={styles.muted}>{t(coverage ? "screenedDestination" : "missingDestinationCoverage")}</p>}
    <div className={styles.actions}>
      <button className={styles.primary} disabled={busy || held}>{t("dispatch")}</button>
      <button className={styles.secondary} type="button" disabled={busy} onClick={() => setCancel(!cancel)}>{t("cancelDispatch")}</button>
      {cancel && <button className={styles.secondary} type="button" disabled={busy} onClick={() => run({ type: "cancel", cropId: crop.id })}>{t("confirmCancel")}</button>}
    </div>
  </form>;
}

function PlantingForm({ block, state, submit, busy }: {
  block: Zone; state: FenceState; busy: boolean;
  submit: (event: FormEvent<HTMLFormElement>, make: (data: FormData) => FenceAction) => void;
}) {
  const t = useTranslations("geofencing");
  const fruits = Array.from(new Set(state.plantings.map(item => item.fruit))).sort();
  const [fruit, setFruit] = useState("");
  const [addingFruit, setAddingFruit] = useState(false);
  const [addingVariety, setAddingVariety] = useState(false);
  const varieties = Array.from(new Set(state.plantings.filter(item => item.fruit === fruit).map(item => item.variety))).sort();
  return <details className={styles.disclosure}><summary>{t("addPlanting")}</summary>
    <form className={styles.form} onSubmit={event => submit(event, data => ({
      type: "plant", blockId: block.id, fruit: read(data, "fruit"), variety: read(data, "variety"), trees: Number(read(data, "trees")),
    }))}>
      <label>{t("fruit")}{addingFruit ? <input name="fruit" required maxLength={120} /> : <select name="fruit" required value={fruit} onChange={event => {
        setFruit(event.target.value); setAddingVariety(false);
      }}>
        <option value="">{t("chooseFruit")}</option>{fruits.map(item => <option key={item}>{item}</option>)}
      </select>}</label>
      <button type="button" className={styles.secondary} onClick={() => setAddingFruit(!addingFruit)}>{t(addingFruit ? "chooseFruit" : "addFruit")}</button>
      <label>{t("variety")}{addingFruit || addingVariety ? <input name="variety" required maxLength={120} /> : <select name="variety" key={fruit} required>
        <option value="">{t("chooseVariety")}</option>{varieties.map(item => <option key={item}>{item}</option>)}
      </select>}</label>
      {!addingFruit && fruit && <button type="button" className={styles.secondary} onClick={() => setAddingVariety(!addingVariety)}>{t(addingVariety ? "chooseVariety" : "addVariety")}</button>}
      <label>{t("trees")}<input name="trees" type="number" required min="1" step="1" /></label>
      <button className={styles.primary} disabled={busy}>{t("savePlanting")}</button>
    </form>
  </details>;
}

function TreatmentSelect({ selected, setSelected, actual = false }: { selected: string[]; setSelected: (ids: string[]) => void; actual?: boolean }) {
  const t = useTranslations("geofencing");
  const [query, setQuery] = useState("");
  const [choice, setChoice] = useState("");
  const matches = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return substanceCatalog.filter(item => item.name.toLowerCase().includes(normalized));
  }, [query]);
  return <fieldset className={styles.treatments}>
    <legend>{t(actual ? "actualTreatments" : "treatments")}</legend>
    <label>{t("findSubstance")}<input type="search" value={query} onChange={event => {
      setQuery(event.target.value); setChoice("");
    }} /></label>
    <div className={styles.actions}>
      <select aria-label={t("chooseSubstance")} value={choice} onChange={event => setChoice(event.target.value)}>
        <option value="">{t("chooseSubstance")}</option>
        {matches.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      <button type="button" className={styles.secondary} disabled={!choice || selected.includes(choice) || selected.length >= 40}
        onClick={() => { setSelected([...selected, choice]); setChoice(""); }}>{t("addSubstance")}</button>
    </div>
    <div className={styles.chips}>{selected.map(id => <button key={id} type="button" onClick={() => setSelected(selected.filter(item => item !== id))}
      aria-label={t("removeSubstance", { name: substanceName(id) })}>{substanceName(id)} ×</button>)}</div>
    <div className={styles.actions}>
      <a href="https://food.ec.europa.eu/plants/pesticides/eu-pesticides-database_en" target="_blank" rel="noreferrer">{t("substanceSource")}</a>
      <a href={reportedRestrictionSource} target="_blank" rel="noreferrer">{t("reportedRestrictionSource", { edition: reportedRestrictionEdition })}</a>
    </div>
  </fieldset>;
}

function HarvestForm({ crop, busy, run }: { crop: Crop; busy: boolean; run: (action: FenceAction) => void }) {
  const t = useTranslations("geofencing");
  const [editing, setEditing] = useState(false);
  const [actual, setActual] = useState(crop.treatments);
  return <form className={styles.form} onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    run({ type: "harvest", cropId: crop.id, grams: Math.round(Number(read(data, "kg")) * 1000), treatments: actual });
  }}>
    <label>{t("harvestWeight")}<input name="kg" type="number" min="0.001" step="0.001" required /></label>
    <p>{t("reportedTreatments", { names: actual.map(substanceName).join(", ") || t("none") })}</p>
    <button className={styles.secondary} type="button" aria-expanded={editing} onClick={() => setEditing(!editing)}>{t("editTreatments")}</button>
    {editing && <TreatmentSelect selected={actual} setSelected={setActual} actual />}
    <button className={styles.primary} disabled={busy}>{t("submitHarvest")}</button>
  </form>;
}

export default function GeofencingWorkspace({ publicDemo = false, initialView }: { publicDemo?: boolean; initialView?: "dashboard" | "assistant" }) {
  const t = useTranslations("geofencing");
  const format = useFormatter();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [actor, setActor] = useState<Actor>({ role: initialView === "assistant" ? "farmer" : "supervisor", farmer: farmers[0] });
  const [tab, setTab] = useState<Tab>(initialView ?? "map");
  const [focus, setFocus] = useState("");
  const [focusRevision, setFocusRevision] = useState(0);
  const [fit, setFit] = useState(0);
  const [editKind, setEditKind] = useState<ZoneKind | null>(null);
  const [draw, setDraw] = useState<{ shape: "Polygon" | "Rectangle"; revision: number } | null>(null);
  const [boundary, setBoundary] = useState<Boundary | null>(null);
  const [parentFarm, setParentFarm] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [readyOnly, setReadyOnly] = useState(false);
  const [trail, setTrail] = useState<Position[] | null>(null);
  const [simulationLot, setSimulationLot] = useState("");
  const [treatments, setTreatments] = useState<string[]>([]);
  const [declining, setDeclining] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ error: boolean; key: string } | null>(null);
  const saving = useRef(false);
  const mapHeading = useRef<HTMLHeadingElement>(null);

  const refresh = useCallback(async () => {
    try {
      if (publicDemo) {
        const incoming: Snapshot = { state: readBrowserFence(), today: calendarDay() };
        setSnapshot(incoming);
        return;
      }
      const response = await fetch(endpoint, { cache: "no-store" });
      if (!response.ok) throw Error();
      const incoming: Snapshot = await response.json();
      setSnapshot(current => !current || incoming.state.revision > current.state.revision || (incoming.state.revision === current.state.revision && incoming.today !== current.today) ? incoming : current);
    } catch {
      setStatus(current => current ?? { error: true, key: "connectionError" });
    }
  }, [publicDemo]);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 10000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (!expanded) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", escape);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", escape);
    };
  }, [expanded]);

  async function run(action: FenceAction, after?: (state: FenceState) => void) {
    if (!snapshot || saving.current) return;
    saving.current = true;
    setBusy(true);
    setStatus(null);
    try {
      if (publicDemo) {
        const request = fenceRequest.parse({ action, actor, revision: snapshot.state.revision });
        const current = readBrowserFence();
        if (current.revision !== request.revision) {
          await refresh();
          setStatus({ error: true, key: "revisionConflict" });
          return;
        }
        const updated = transition(current, request.actor, request.action, new Date(), () => crypto.randomUUID());
        writeBrowserFence(updated);
        setSnapshot({ state: updated, today: calendarDay() });
        setStatus({ error: false, key: "saved" });
        after?.(updated);
        return;
      }
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, actor, revision: snapshot.state.revision }),
      });
      const incoming = await response.json();
      if (!response.ok) {
        if (response.status === 409) await refresh();
        setStatus({ error: true, key: typeof incoming.error === "string" ? incoming.error : "connectionError" });
        return;
      }
      setSnapshot(incoming);
      setStatus({ error: false, key: "saved" });
      after?.(incoming.state);
    } catch {
      setStatus({ error: true, key: "connectionError" });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>, make: (data: FormData) => FenceAction, after?: (state: FenceState) => void) {
    event.preventDefault();
    void run(make(new FormData(event.currentTarget)), after);
  }

  const state = snapshot?.state;
  const supplyRecords = useMemo(() => state ? previewSupplyRecords(state) : [], [state]);
  const today = snapshot?.today ?? "";
  const zones = state?.zones;
  const plantings = state?.plantings;
  const crops = state?.crops;
  const describe = useCallback((zone: Zone) => {
    const parent = zones?.find(item => item.id === zone.farmId);
    const trees = plantings?.filter(item => item.blockId === zone.id).reduce((sum, item) => sum + item.trees, 0) ?? 0;
    const count = zone.kind === "farm" ? zones?.filter(item => item.farmId === zone.id).length ?? 0 : crops?.filter(item => item.warehouseId === zone.id && ["warehouse", "packed"].includes(item.stage)).length ?? 0;
    if (zone.kind === "block") return t("blockSummary", { farm: parent?.name ?? "", count: trees });
    return t(zone.kind === "farm" ? "farmSummary" : "warehouseSummary", { count });
  }, [zones, plantings, crops, t]);
  const selected = zones?.find(item => item.id === focus);
  const statuses = useMemo(() => Object.fromEntries((zones ?? []).filter(zone => zone.kind === "block")
    .map(zone => [zone.id, blockStatus(zone.id, crops ?? [], today)] as const)), [zones, crops, today]);
  const readyCount = Object.values(statuses).filter(item => item === "harvestReady").length;
  const draftIssue = boundary && editKind && state ? zoneGeometryIssue(editKind, boundary, state.zones, parentFarm) : null;
  const simulationLots = crops?.filter(crop => crop.warehouseId && ["warehouse", "packed", "dispatched"].includes(crop.stage)) ?? [];
  const simulationCrop = simulationLots.find(crop => crop.id === simulationLot);
  const simulationBlock = zones?.find(zone => zone.id === simulationCrop?.blockId);
  const simulationZones = simulationCrop
    ? zones?.filter(zone => [simulationCrop.blockId, simulationCrop.warehouseId, simulationBlock?.farmId].includes(zone.id)) ?? []
    : zones ?? [];
  const events = trail ? boundaryCrossings(simulationZones, trail) : [];
  const pending = crops?.filter(crop => actor.role === "supervisor"
    ? ["pending", "harvested", "inventory", "packed"].includes(crop.stage) || (crop.stage === "approved" && crop.due <= today)
    : actor.role === "warehouse" ? crop.stage === "warehouse"
      : (crop.stage === "assigned" && crop.assignee === actor.farmer) || (crop.grower === actor.farmer && crop.stage === "declined")) ?? [];
  const selectedTasks = pending.filter(crop => selected?.kind === "block" ? crop.blockId === selected.id
    : selected?.kind === "warehouse" && crop.warehouseId === selected.id);
  const inventory = crops?.filter(item => inventoryStages.includes(item.stage)) ?? [];
  const zoneName = (id: string | undefined) => zones?.find(item => item.id === id)?.name ?? "—";
  const mass = (grams: number) => format.number(grams / 1000, { style: "unit", unit: "kilogram", maximumFractionDigits: 3 });
  const showOnMap = (id: string) => {
    setFocus(id); setFocusRevision(n => n + 1); setTab("map"); setPanelOpen(true);
    requestAnimationFrame(() => mapHeading.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };
  const openZone = (kind: ZoneKind) => {
    setEditKind(kind); setDraw(null); setBoundary(null); setTrail(null); setPanelOpen(true);
    setParentFarm(selected?.kind === "farm" ? selected.id : selected?.farmId ?? "");
  };
  const focusZone = useCallback((id: string) => { setFocus(id); setPanelOpen(true); }, []);
  const addTrail = useCallback((points: Position[]) => setTrail(current =>
    current ? points.reduce(includeSimulationPoint, current) : current), []);
  const startSimulation = (crop?: Crop) => {
    openZoneClose();
    setPanelOpen(true);
    const start = zones?.find(zone => zone.id === crop?.blockId) ??
      (selected?.kind === "block" ? selected : zones?.find(zone => zone.kind === "block")) ?? zones?.[0];
    setTrail(crop?.simulation?.length ? crop.simulation : start ? [zoneInterior(start)] : [[67.116, 25.108]]);
  };
  const exitMap = () => { setExpanded(false); setTab("inbox"); };

  const saveZone = (event: FormEvent<HTMLFormElement>) => {
    if (!boundary || !editKind || draftIssue) return;
    submit(event, data => ({
      type: "zone", kind: editKind, boundary, name: read(data, "name"),
      ...(editKind === "block" ? { farmId: read(data, "farm") } : {}),
    }), updated => {
      openZoneClose();
      const zone = updated.zones.at(-1);
      if (zone) showOnMap(zone.id);
    });
  };
  const openZoneClose = () => { setEditKind(null); setDraw(null); setBoundary(null); };

  function task(crop: Crop) {
    const action = (type: "approve" | "receive") => void run({ type, cropId: crop.id });
    if (actor.role === "farmer") {
      if (crop.stage === "declined") return <p className={styles.warning}>{crop.rejection}</p>;
      return <HarvestForm crop={crop} busy={busy} run={run} />;
    }
    if (actor.role === "warehouse") return <form className={styles.form} onSubmit={event => submit(event, data => ({
      type: "pack", cropId: crop.id, grams: Math.round(Number(read(data, "kg")) * 1000), packages: Number(read(data, "packages")), label: read(data, "label"),
    }))}>
      <label>{t("packageCount")}<input name="packages" type="number" min="1" step="1" required /></label>
      <label>{t("packedWeight")}<input name="kg" type="number" min="0.001" max={crop.harvest!.grams / 1000} step="0.001" required /></label>
      <label>{t("lotLabel")}<input name="label" required maxLength={120} /></label>
      <button className={styles.primary} disabled={busy}>{t("submitPacking")}</button>
    </form>;
    switch (crop.stage) {
      case "pending": return <>
        <div className={styles.actions}>
          <button className={styles.primary} disabled={busy} onClick={() => action("approve")}>{t("approve")}</button>
          <button className={styles.secondary} disabled={busy} onClick={() => setDeclining(declining === crop.id ? "" : crop.id)}>{t("decline")}</button>
        </div>
        {declining === crop.id && <form className={styles.form} onSubmit={event => submit(event, data => ({ type: "decline", cropId: crop.id, reason: read(data, "reason") }), () => setDeclining(""))}>
          <label>{t("declineReason")}<input name="reason" required maxLength={120} /></label><button className={styles.primary} disabled={busy}>{t("sendDecision")}</button>
        </form>}
      </>;
      case "approved": return <form className={styles.form} onSubmit={event => submit(event, data => ({
        type: "assign", cropId: crop.id, farmer: read(data, "farmer") as Actor["farmer"],
      }))}>
        <label>{t("assignFarmer")}<select name="farmer" defaultValue={crop.grower}>{farmers.map(name => <option key={name}>{name}</option>)}</select></label>
        <button className={styles.primary} disabled={busy}>{t("assignHarvest")}</button>
      </form>;
      case "harvested": return <button className={styles.primary} disabled={busy} onClick={() => action("receive")}>{t("addInventory")}</button>;
      case "inventory": return <form className={styles.form} onSubmit={event => submit(event, data => ({ type: "warehouse", cropId: crop.id, warehouseId: read(data, "warehouse") }))}>
        <label>{t("warehouse")}<select name="warehouse" required><option value="">{t("chooseWarehouse")}</option>
          {zones?.filter(zone => zone.kind === "warehouse").map(zone => <option value={zone.id} key={zone.id}>{zone.name}</option>)}
        </select></label>
        <button className={styles.primary} disabled={busy}>{t("assignWarehouse")}</button>
      </form>;
      case "packed": return <DispatchForm crop={crop} busy={busy} run={action => void run(action, () => { setExpanded(false); setTab("inventory"); })} />;
      default: return null;
    }
  }

  const statusMessage = status && <div className={status.error ? styles.warning : styles.status} role={status.error ? "alert" : "status"}>{t(status.key)}</div>;
  return <main className={styles.workspace}>
    <header className={styles.header} inert={expanded}>
      <div>
        <Link className={styles.back} href="/ecosystem">{t("ecosystem")} <ChevronRight size={14} /></Link>
        <h1>{t("title")}</h1>
        <p>{t("subtitle")}</p>
        {publicDemo && <p>{t("publicDemoNotice")}</p>}
      </div>
      <div className={styles.controls}><ThemeToggle /><label>{t("previewRole")}
        <select value={actor.role} disabled={busy} onChange={event => {
          const role = event.target.value as Role;
          setActor({ ...actor, role }); setTab(role === "supervisor" ? "map" : "inbox"); openZoneClose(); setTrail(null); setExpanded(false); setStatus(null);
        }}>{roles.map(role => <option key={role} value={role}>{t(role)}</option>)}</select>
      </label>
      {actor.role === "farmer" && <label>{t("farmer")}<select value={actor.farmer} disabled={busy} onChange={event => {
        setActor({ ...actor, farmer: event.target.value as Actor["farmer"] });
        setTreatments([]); setStatus(null);
      }}>{farmers.map(name => <option key={name}>{name}</option>)}</select></label>}</div>
    </header>

    <nav className={styles.nav} aria-label={t("workspaceNav")} inert={expanded}>
      {actor.role === "supervisor" && <button aria-current={tab === "dashboard" ? "page" : undefined} onClick={() => setTab("dashboard")}><LayoutDashboard size={18} />{t("dashboard")}</button>}
      <button aria-current={tab === "map" ? "page" : undefined} onClick={() => setTab("map")}><MapPinned size={18} />{t("map")}</button>
      <button aria-current={tab === "inbox" ? "page" : undefined} onClick={() => setTab("inbox")}><Bell size={18} />{t("inbox")}{pending.length > 0 && <span>{pending.length}</span>}</button>
      {actor.role === "supervisor" && <button aria-current={tab === "inventory" ? "page" : undefined} onClick={() => setTab("inventory")}><Package size={18} />{t("inventory")}</button>}
      {actor.role === "farmer" && <button aria-current={tab === "assistant" ? "page" : undefined} onClick={() => setTab("assistant")}><MessageCircle size={18} />{t("assistant")}</button>}
    </nav>
    {tab !== "map" && statusMessage}
    {!state ? <>{tab === "map" && statusMessage}<p>{t("loading")}</p></> : tab === "dashboard" && actor.role === "supervisor" ? <SupplyDashboard records={supplyRecords} preview /> : tab === "assistant" && actor.role === "farmer" ? <OperationsAssistant key={actor.farmer} records={supplyRecords.filter(item => state.crops.some(crop => crop.id === item.id && (crop.grower === actor.farmer || crop.assignee === actor.farmer)))} preview /> : tab === "map" ? <div className={[styles.mapLayout, styles.mapWorkspace, expanded ? styles.expanded : "", panelOpen ? "" : styles.panelCollapsed].join(" ")}>
      <section className={styles.mapPanel}>
        <div className={styles.mapHeader}>
          <h2 ref={mapHeading}>{t("map")}</h2>
          <div className={styles.mapPrimaryActions}>
            <button type="button" className={styles.secondary} onClick={() => { setFocus(""); setFit(n => n + 1); }}><LocateFixed size={16} />{t("fitMap")}</button>
            {actor.role === "supervisor" && <button type="button" className={styles.secondary} aria-pressed={Boolean(trail)} onClick={() => {
              if (trail) setTrail(null);
              else { setSimulationLot(""); startSimulation(); }
            }}><Route size={16} />{t(trail ? "exitSimulation" : "startSimulation")}</button>}
            <details className={styles.mapOptions}><summary>{t("mapOptions")}</summary><div className={styles.actions}>
              <button type="button" className={styles.secondary} aria-pressed={readyOnly} onClick={() => setReadyOnly(!readyOnly)}>{t("readyFilter", { count: readyCount })}</button>
              <button type="button" className={styles.secondary} aria-expanded={panelOpen} onClick={() => setPanelOpen(!panelOpen)}>
                <PanelRight size={16} />{t(panelOpen ? "hidePanel" : "showPanel")}
              </button>
              <button type="button" className={styles.secondary} aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>
                {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}{t(expanded ? "exitExpanded" : "expandMap")}
              </button>
            </div></details>
          </div>
        </div>
        {statusMessage}
        <Map zones={state.zones} focused={focus} focusRevision={focusRevision} onSelect={focusZone} describe={describe}
          fit={fit} expanded={expanded} blockStatuses={statuses} readyOnly={readyOnly}
          drawing={draw && editKind ? { ...draw, kind: editKind, farmId: parentFarm } : undefined}
          onDraw={setBoundary} label={t("map")} tileFallbackLabel={t("mapTilesFallback")}
          tileUnavailableLabel={t("mapTilesUnavailable")} retryTilesLabel={t("retryMapTiles")}
          simulationPath={trail ?? undefined} onTrail={trail ? addTrail : undefined} markerLabel={t("simulationMarker")} />
        <div className={styles.legend}>
          {kinds.filter(kind => kind !== "block").map(kind => <span className={styles[kind]} key={kind}><i />{t(kind)}</span>)}
          {(["growing", "harvestReady", "assigned", "pending", "noActiveCrop"] as const).map(stage =>
            <span className={styles[stage]} key={stage}><i />{t(stage)}</span>)}
        </div>
      </section>
      {panelOpen && <aside className={styles.sidebar}>
        {trail ? <Section title={t("simulationTitle")}>
          <p className={styles.muted}>{t("simulationHelp")}</p>
          <div className={styles.form}>
            {simulationLots.length > 0 && <label>{t("attachSimulation")}<select value={simulationLot} onChange={event => {
              setSimulationLot(event.target.value);
              startSimulation(simulationLots.find(item => item.id === event.target.value));
            }}>
              <option value="">{t("practiceSimulation")}</option>
              {simulationLots.map(crop => <option key={crop.id} value={crop.id}>{crop.fruit} · {crop.variety} · {zoneName(crop.blockId)} · {crop.id.slice(0, 6)}</option>)}
            </select></label>}
          </div>
          <div className={styles.actions} aria-label={t("moveMarker")}>
            {([{ label: "north", change: [0, .001] }, { label: "east", change: [.001, 0] }, { label: "south", change: [0, -.001] }, { label: "west", change: [-.001, 0] }] as const).map(({ label, change }) =>
              <button key={label} className={styles.secondary} onClick={() => {
                const point = trail.at(-1)!;
                addTrail([[((point[0] + change[0] + 540) % 360) - 180, Math.max(-85, Math.min(85, point[1] + change[1]))]]);
              }}>{t(label)}</button>)}
          </div>
          <div className={styles.actions}>
            {simulationCrop && <button className={styles.primary} disabled={busy || trail.length < 2}
              onClick={() => void run({ type: "simulation", cropId: simulationCrop.id, path: trail })}>{t("saveSimulation")}</button>}
            <button className={styles.secondary} onClick={() => {
              const block = simulationBlock;
              if (block) setTrail([zoneInterior(block)]);
              else startSimulation();
            }}>{t("resetSimulation")}</button>
          </div>
          <h3>{t("crossings")}</h3>
          {events.length === 0 && <p className={styles.muted}>{t("noCrossings")}</p>}
          <ol className={styles.crossings} aria-live="polite">{events.map((event, index) =>
            <li key={index}>{t(event.entered ? "zoneEntered" : "zoneExited", { name: zoneName(event.zoneId) })}</li>)}</ol>
        </Section> : <>
        {selected && <Section title={selected.name}>
          <p>{describe(selected)}</p>
          {selected.kind === "farm" && <ul className={styles.simpleList}>{state.zones.filter(zone => zone.farmId === selected.id).map(zone =>
            <li key={zone.id}><button className={styles.textButton} onClick={() => showOnMap(zone.id)}>{zone.name} · {t(statuses[zone.id])}</button></li>)}</ul>}
          {selected.kind === "block" && <>
            <p className={styles.stageLabel}><span className={styles.pill}>{t(statuses[selected.id])}</span></p>
            <ul className={styles.simpleList}>{state.plantings.filter(item => item.blockId === selected.id).map(item =>
              <li key={item.id}>{item.fruit} · {item.variety} · {t("treeCount", { count: item.trees })}</li>)}</ul>
            {actor.role === "supervisor" && <PlantingForm key={selected.id} block={selected} state={state} submit={submit} busy={busy} />}
            {actor.role === "farmer" && <button className={styles.secondary} onClick={exitMap}>{t("cultivationReport")}</button>}
          </>}
          {selected.kind === "warehouse" && <ul className={styles.simpleList}>{state.crops.filter(item => item.warehouseId === selected.id).map(item =>
            <li key={item.id}>{item.variety} · {t(item.stage)}</li>)}</ul>}
          {selectedTasks.map(crop => <details key={crop.id} className={styles.disclosure} open={selectedTasks.length === 1}>
            <summary>{crop.variety} · {t(crop.stage === "approved" ? "harvestReady" : crop.stage)}</summary>
            {task(crop)}
          </details>)}
        </Section>}
        <Section title={t("locations")}>
          {actor.role === "supervisor" && <div className={styles.actions}>
            {kinds.map(kind => <button key={kind} className={styles.secondary} disabled={busy || (kind === "block" && !state.zones.some(zone => zone.kind === "farm"))}
              onClick={() => openZone(kind)}>{t(kind === "farm" ? "addFarm" : kind === "block" ? "addBlock" : "addWarehouse")}</button>)}
          </div>}
          {editKind && <form className={styles.form} onSubmit={saveZone}>
            <label>{t("zoneName")}<input name="name" required maxLength={120} /></label>
            {editKind === "block" && <label>{t("farm")}<select name="farm" required value={parentFarm} onChange={event => setParentFarm(event.target.value)}>
              <option value="">{t("chooseFarm")}</option>
              {state.zones.filter(zone => zone.kind === "farm").map(zone => <option value={zone.id} key={zone.id}>{zone.name}</option>)}
            </select></label>}
            <p className={styles.muted}>{t(boundary ? "boundaryDrawn" : draw ? "drawOnMap" : "chooseShape")}</p>
            <div className={styles.actions}>
              {(["Polygon", "Rectangle"] as const).map(shape => <button type="button" className={styles.secondary} key={shape}
                onClick={() => { setDraw({ shape, revision: (draw?.revision ?? 0) + 1 }); setBoundary(null); mapHeading.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }}>{t(shape === "Polygon" ? "drawPolygon" : "drawRectangle")}</button>)}
              <button className={styles.primary} disabled={busy || !boundary || Boolean(draftIssue)}>{t("saveZone")}</button>
              <button className={styles.secondary} type="button" onClick={openZoneClose}>{t("cancel")}</button>
            </div>
          </form>}
          <ul className={styles.locations}>{state.zones.filter(zone => !readyOnly || zone.kind !== "block" || statuses[zone.id] === "harvestReady").map(zone => <li key={zone.id}>
            <button type="button" className={zone.id === focus ? styles.selected : ""} onClick={() => showOnMap(zone.id)}>
              {zone.kind === "warehouse" ? <Warehouse size={17} /> : zone.kind === "block" ? <Sprout size={17} /> : <Layers3 size={17} />}
              <span><strong>{zone.name}</strong><small>{t(zone.kind === "block" ? statuses[zone.id] : zone.kind)}</small></span>
              <span className={styles.mapLink}>{t("showOnMap")}</span>
            </button>
          </li>)}</ul>
        </Section>
        </>}
      </aside>}
    </div> : tab === "inbox" ? <div className={styles.board}>
      <Section title={t("inbox")}>
        {!pending.length && <p className={styles.muted}>{t("allCaughtUp")}</p>}
        <div className={styles.cards}>{pending.map(crop => <article className={styles.card} key={crop.id}>
          <header><span className={styles.pill}>{t(crop.stage === "approved" ? "harvestReady" : crop.stage)}</span><h3>{crop.variety} · {crop.fruit}</h3></header>
          <p>{zoneName(crop.blockId)} · {zoneName(crop.warehouseId) === "—" ? crop.grower : zoneName(crop.warehouseId)}</p>
          <p>{t("expectedHarvest", { date: crop.due })}</p>
          {crop.harvest && <p>{t("harvestedMass", { mass: mass(crop.harvest.grams) })}</p>}
          {crop.packing && <p>{t("packedSummary", { count: crop.packing.packages, mass: mass(crop.packing.grams), label: crop.packing.label })}</p>}
          {actor.role === "supervisor" && <p>{t("reportedTreatments", { names: harvestTreatments(crop).map(substanceName).join(", ") || t("none") })}</p>}
          {task(crop)}
          <button className={styles.textButton} onClick={() => showOnMap(crop.warehouseId ?? crop.blockId)}>{t("showOnMap")}</button>
        </article>)}</div>
      </Section>
      {actor.role === "farmer" && <Section title={t("cultivationReport")}>
        <form className={styles.form} onSubmit={event => submit(event, data => ({
          type: "cultivate", plantingId: read(data, "planting"), due: read(data, "due"), treatments,
        }), () => setTreatments([]))}>
          <label>{t("cultivationBlock")}<select name="planting" required defaultValue={state.plantings.find(item => item.blockId === focus)?.id ?? ""}>
            <option value="">{t("choosePlanting")}</option>
            {state.plantings.map(item => <option key={item.id} value={item.id}>{zoneName(item.blockId)} · {item.fruit} / {item.variety}</option>)}
          </select></label>
          <label>{t("expectedDate")}<input name="due" type="date" min={today} required /></label>
          <TreatmentSelect selected={treatments} setSelected={setTreatments} />
          <label className={styles.check}><input name="confirm" type="checkbox" required />{t("confirmTreatments")}</label>
          <button className={styles.primary} disabled={busy || !state.plantings.length}>{t("submitCultivation")}</button>
        </form>
        <h3>{t("myReports")}</h3>
        <ul className={styles.simpleList}>{state.crops.filter(item => item.grower === actor.farmer).map(item =>
          <li key={item.id}>{item.variety} · {zoneName(item.blockId)} · {t(item.stage)}</li>)}</ul>
      </Section>}
      {actor.role === "supervisor" && <Section title={t("cultivated")}>
        <ul className={styles.simpleList}>{state.crops.filter(item => item.stage === "approved").map(item =>
          <li key={item.id}>{item.variety} · {zoneName(item.blockId)} · {t("expectedHarvest", { date: item.due })}</li>)}</ul>
        {!state.crops.some(item => item.stage === "approved") && <p className={styles.muted}>{t("noCultivated")}</p>}
      </Section>}
    </div> : <Section title={t("inventory")}>
      {!inventory.length && <p className={styles.muted}>{t("emptyInventory")}</p>}
      <div className={styles.cards}>{inventory.map(crop => <article className={styles.card} key={crop.id}>
        <header><span className={styles.pill}>{t(crop.stage)}</span><h3>{crop.variety} · {crop.fruit}</h3></header>
        <p>{zoneName(crop.blockId)}{crop.warehouseId && " → " + zoneName(crop.warehouseId)}</p>
        {crop.harvest && <p>{t("harvestedMass", { mass: mass(crop.harvest.grams) })}</p>}
        {crop.packing && <p>{t("packedSummary", { count: crop.packing.packages, mass: mass(crop.packing.grams), label: crop.packing.label })}</p>}
        {crop.shipment ? <TraceCode token={crop.shipment.token} publicDemo={publicDemo} /> : ["inventory", "packed"].includes(crop.stage) &&
          <button className={styles.secondary} onClick={() => setTab("inbox")}><ScanLine size={16} />{t("inbox")}</button>}
      </article>)}</div>
    </Section>}
  </main>;
}
