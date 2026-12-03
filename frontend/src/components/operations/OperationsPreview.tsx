"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import ThemeToggle from "@/components/layout/ThemeToggle";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import QRCode from "qrcode";
import { completedAjwaDemo, demoBoundaries, exampleOperations, replayOperations, type OperationInput } from "@/lib/operations/demo";
import { canOperate, operationRoles, type OperationRole } from "@/lib/operations/permissions";
import { catalogKinds, indexCatalog, searchIndexedCatalog, type CatalogKind } from "@/lib/operations/catalog";
import ClearanceForm from "./ClearanceForm";
import OperationsOverview from "./OperationsOverview";
import OperationsAudit from "./OperationsAudit";
import ConsignmentLabel, { printQr } from "./ConsignmentLabel";
import DateVarietyObservation from "./DateVarietyObservation";
import { FieldMeasurementInputs, FieldMeasurementSummary, QualityMeasurementInputs, QualityMeasurementSummary, readFieldMeasurements, readQualityMeasurements } from "./FieldMeasurements";
import type { InventoryHandoff } from "@/lib/operations/inventory-envelope";
import { acceptsAttachment, applyCommand, assignedShipment, balance, operatorCropStage, operatorCropStages, currentFieldReport, initialWorkflow, latestFieldReport, lastStockMovement, overlappingPlots, packageContents, packageLineage, reconcileLot, shipmentRoots, storageLocations, toGrams, transferOutstanding, type Boundary, type BoundaryRevisionEvidence, type Command, type Facility, type QualityReview, type Workflow } from "@/lib/operations/workflow";
import styles from "./operations.module.css";

const BoundaryMap = dynamic(() => import("./BoundaryMap"), { ssr: false, loading: () => <p>Loading boundary editor…</p> });
const storageKey = "fruitelligence.operations-preview.v1";
const demoSite = "ajwa-demo-site";
const modules = ["Overview", "Farms", "Catalog", "Stock", "Processing", "Shipments", "Trace and recall", "Audit"] as const;
type Module = typeof modules[number];
const kg = (grams: number) => `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 }).format(grams / 1000)} kg`;
const field = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const grams = (form: FormData, key: string) => toGrams(field(form, key));
function packingFrom(form: FormData) {
  return {
    packagingCode: field(form, "packagingCode"), labelRevision: field(form, "labelRevision"),
    storageInstructions: field(form, "storageInstructions"),
    ...(field(form, "bestBefore") ? { bestBefore: field(form, "bestBefore") } : {}),
  };
}
type FormOperation = Exclude<OperationInput, { type: "assess" }> | Omit<Extract<OperationInput, { type: "assess" }>, "decision">;

function Section({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return <section id={id} className={styles.card}><h2>{title}</h2>{children}</section>;
}

function Input({ name, label, type = "text", value, optional }: { name: string; label: string; type?: string; value?: string; optional?: boolean }) {
  return <label>{label}<input required={!optional} name={name} type={type} defaultValue={value} maxLength={160} inputMode={type === "text" && label.includes("kg") ? "decimal" : undefined} /></label>;
}

function Choice({ name, label, choices, value = "" }: { name: string; label: string; choices: string[]; value?: string }) {
  return <label>{label}<select name={name} required defaultValue={value}>
    <option value="" disabled>Choose…</option>
    {choices.map(value => <option key={value}>{value}</option>)}
  </select></label>;
}

function PackingFields({ codes, selected }: { codes: string[]; selected?: string }) {
  return <>
    <Input name="serial" label="Unique package serial" />
    <Choice name="packagingCode" label="Packaging code" choices={codes} value={selected} />
    <Input name="labelRevision" label="Label revision" /><Input name="storageInstructions" label="Storage instructions" />
    <Input name="bestBefore" label="Best-before date (optional)" type="date" optional />
  </>;
}

function boundarySummary(evidence?: BoundaryRevisionEvidence) {
  if (!evidence) return "";
  return ` · ${evidence.source} · Observed ${evidence.surveyedOn}${evidence.accuracyMetres === undefined ? "" : ` · Accuracy ${evidence.accuracyMetres} m`}`;
}

type TraceLabel = { serial: string; token: string; scope?: "consignment" };
type LiveWorkspace = { id: string; name: string; revision: number; workflow: Workflow; labels: TraceLabel[]; roles: OperationRole[]; inventoryHandoff: InventoryHandoff };

export default function OperationsPreview({ live, workforce = false }: { live?: LiveWorkspace; workforce?: boolean }) {
  const [state, setState] = useState(() => live?.workflow ?? initialWorkflow());
  const [loaded, setLoaded] = useState(!!live);
  const [revision, setRevision] = useState(live?.revision ?? 0);
  const [labels, setLabels] = useState(live?.labels ?? []);
  const [handoff, setHandoff] = useState(live?.inventoryHandoff);
  const [refreshingHandoff, setRefreshingHandoff] = useState(false);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const lastRequest = useRef<{ commandId: string; expectedRevision: number; payload: string } | null>(null);
  const [module, setModule] = useState<Module>("Overview");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [boundary, setBoundary] = useState("");
  const [site, setSite] = useState<"farm" | "plot" | "named">("farm");
  const [selectedCycle, setSelectedCycle] = useState("");
  const [pickupLot, setPickupLot] = useState("");
  const [stockLot, setStockLot] = useState("");
  const [processingBalance, setProcessingBalance] = useState<{ input: number; output: number; loss: number }>();
  const [receiptTransfer, setReceiptTransfer] = useState("");
  const [packLot, setPackLot] = useState("");
  const [shipmentBox, setShipmentBox] = useState("");
  const [processLot, setProcessLot] = useState("");
  const [processRun, setProcessRun] = useState("");
  const [inputRows, setInputRows] = useState(1);
  const [outputRows, setOutputRows] = useState(1);
  const [plantingBlock, setPlantingBlock] = useState("");
  const [plantingFruit, setPlantingFruit] = useState("");
  const [plantingVariety, setPlantingVariety] = useState("");
  const [inlineTemplate, setInlineTemplate] = useState("");
  const [inlinePackaging, setInlinePackaging] = useState("");
  const [registerBlock, setRegisterBlock] = useState("");
  const [focusedBlock, setFocusedBlock] = useState("");
  const [inspectionLot, setInspectionLot] = useState("");
  const [prediction, setPrediction] = useState<QualityReview["model"]>();
  const [serial, setSerial] = useState("");
  const [qr, setQr] = useState("");
  const [traceLink, setTraceLink] = useState("");
  const [role, setRole] = useState<OperationRole | "all">("all");
  const [catalogTerm, setCatalogTerm] = useState("");
  const [catalogKind, setCatalogKind] = useState<CatalogKind | "all">("all");
  const [newCatalogKind, setNewCatalogKind] = useState<CatalogKind>("commodity");
  const [catalogPage, setCatalogPage] = useState(0);
  const [includeInactive, setIncludeInactive] = useState(false);

  useEffect(() => {
    if (live) return;
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) setState(replayOperations(JSON.parse(stored) as Command[]));
      const query = new URLSearchParams(location.search);
      const requested = query.get("box");
      if (requested) {
        setSerial(requested);
        setModule("Trace and recall");
      }
      else if (query.has("consignment")) setModule("Shipments");
    } catch {
      setError("The saved scenario could not be opened. Use Start empty or Load Ajwa scenario to continue.");
    } finally {
      setLoaded(true);
    }
  }, [live]);

  const onDraw = useCallback((value: Boundary) => setBoundary(JSON.stringify(value)), []);
  const localBox = state.packages.find(item => item.serial === serial);
  const showSampleTrace = !live && !localBox && serial === "demo-box-02";
  const sampleTrace = useMemo(() => showSampleTrace ? completedAjwaDemo() : undefined, [showSampleTrace]);
  const traceState = sampleTrace ?? state;
  const box = localBox ?? sampleTrace?.packages.find(item => item.serial === serial);
  const consignment = box && assignedShipment(traceState, box.serial);
  const traceToken = labels.find(label => !label.scope && label.serial === serial)?.token;
  const liveMode = !!live;
  const canPrint = !!box && !box.recalled && !box.returnedAt && !!consignment &&
    ["ready", "dispatched", "delivered"].includes(consignment.state) && (!liveMode || !!traceToken);
  useEffect(() => {
    setQr("");
    setTraceLink("");
    if (!canPrint) return;
    let active = true;
    const destination = liveMode ? `/trace/${traceToken}` : serial === "fast-box" ? "/fast-box-trace.html" : "/operations-preview";
    const url = new URL(destination, location.origin);
    if (destination === "/operations-preview") url.searchParams.set("box", serial);
    setTraceLink(url.toString());
    QRCode.toDataURL(url.toString(), { width: 232, margin: 2 }).then(data => {
      if (active) setQr(data);
    }).catch(() => { if (active) setError("The QR label could not be generated."); });
    return () => { active = false; };
  }, [canPrint, serial, liveMode, traceToken]);

  function store(next: typeof state, message: string) {
    localStorage.setItem(storageKey, JSON.stringify(next.events));
    setState(next);
    setError("");
    setNotice(message);
  }

  function attempt(action: () => void) {
    try { action(); }
    catch (cause) {
      setError(cause instanceof Error ? cause.message : "This operation could not be saved.");
      setNotice("");
    }
  }

  const endpoint = live ? `/api/${workforce ? "" : "admin/"}operations/${live.id}` : "";
  async function refreshHandoff() {
    if (!endpoint || inFlight.current || refreshingHandoff) return;
    setRefreshingHandoff(true);
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      if (!response.ok) throw new Error("The inventory handoff status could not be refreshed.");
      setHandoff((await response.json()).inventoryHandoff);
      setError("");
    } catch {
      setError("The inventory handoff status could not be refreshed.");
    } finally {
      setRefreshingHandoff(false);
    }
  }

  async function runLive(input: FormOperation, file?: File, onSaved?: () => void) {
    if (!live || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (file && file.size > 2_097_152) throw new Error("Choose an attachment no larger than 2 MB.");
      const digest = file ? await crypto.subtle.digest("SHA-256", await file.arrayBuffer()) : null;
      const payload = JSON.stringify([input, digest ? [...new Uint8Array(digest)] : null]);
      if (lastRequest.current?.expectedRevision !== revision || lastRequest.current.payload !== payload) {
        lastRequest.current = { commandId: crypto.randomUUID(), expectedRevision: revision, payload };
      }
      const command = JSON.stringify({ commandId: lastRequest.current.commandId, expectedRevision: revision, input });
      const response = await fetch(endpoint, {
        method: "POST",
        headers: file ? { "Content-Type": "application/octet-stream", "X-Operations-Command": encodeURIComponent(command) } : { "Content-Type": "application/json" },
        body: file ?? command,
      });
      const result = await response.json();
      if (result.code === "REVISION_CONFLICT") {
        const current = await fetch(endpoint, { cache: "no-store" });
        if (current.ok) {
          const refreshed = await current.json();
          setState(refreshed.workflow);
          setRevision(refreshed.revision);
          setLabels(refreshed.labels);
          setHandoff(refreshed.inventoryHandoff);
        }
        throw new Error("Another operator changed this site. Review the latest records before submitting again.");
      }
      if (!response.ok) throw new Error(typeof result.message === "string" ? result.message : "This operation could not be saved.");
      lastRequest.current = null;
      setState(result.workflow);
      setRevision(result.revision);
      setLabels(result.labels);
      setHandoff(result.inventoryHandoff);
      setNotice("Change saved.");
      onSaved?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This operation could not be saved.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  function run(input: FormOperation, onSaved?: () => void) {
    if (live) { void runLive(input, undefined, onSaved); return; }
    if (input.type === "assess") throw new Error("Reviewed assessment requires the protected workspace.");
    if (!canOperate({ userId: "preview-user", assignments: (role === "all" ? operationRoles : [role])
      .map(item => ({ siteId: demoSite, role: item })) }, input.type, [demoSite])) {
      throw new Error("This preview role cannot perform the selected operation.");
    }
    const command = { ...input, id: crypto.randomUUID(), at: new Date().toISOString() } as Command;
    store(applyCommand(state, command), "Change saved.");
    onSaved?.();
  }

  function submit(event: FormEvent<HTMLFormElement>, input: (form: FormData) => FormOperation, onSaved?: (operation: FormOperation) => void) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    attempt(() => {
      const operation = input(form);
      const file = form.get("documentFile");
      const notify = onSaved && (() => onSaved(operation));
      if (live && acceptsAttachment(operation.type) && file instanceof File && file.size > 0) void runLive(operation, file, notify);
      else run(operation, notify);
    });
  }

  function action(input: FormOperation) {
    attempt(() => run(input));
  }

  const lots = state.lots.map(lot => lot.id);
  const storage = storageLocations(state);
  const stockColumns = ["field", "transit", ...storage, "rejected", "quality-hold", "packed", "dispatched", "return-quarantine", "return-rework", "return-discarded", "count-loss", "transit-shortage"];
  const activeCatalog = (state.catalog ?? []).filter(item => !item.retired);
  const catalogIndex = useMemo(() => indexCatalog(state.catalog ?? []), [state.catalog]);
  const filteredCatalog = searchIndexedCatalog(catalogIndex, catalogTerm, catalogKind, includeInactive);
  const lastCatalogPage = Math.max(0, Math.ceil(filteredCatalog.length / 10) - 1);
  const currentCatalogPage = Math.min(catalogPage, lastCatalogPage);
  const runs = state.runs ?? [];
  const reversibleMoves = state.movements.filter(move => move.reversible && !state.movements.some(item => item.reverses === move.id));
  const cycle = state.cycles?.find(item => item.id === selectedCycle);
  const cycleContext = cycle ? { cycleId: cycle.id } : {};
  const cropStage = operatorCropStage(cycle?.stage ?? state.stage);
  const report = latestFieldReport(state, cycle?.id);
  const activeReport = currentFieldReport(state, cycle?.id);
  const activeReportRevision = activeReport ? state.reports.indexOf(activeReport) + 1 : 0;
  const transfer = state.transfers?.find(item => item.reference === receiptTransfer && transferOutstanding(item) > 0);
  const receivingBins = transfer ? (state.bins ?? []).filter(bin => bin.facility === transfer.destination).map(bin => `bin-${bin.id}`) : [];
  function openRecord(module: Module, id: string) {
    setModule(module);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const target = document.getElementById(id);
      if (target instanceof HTMLDetailsElement) target.open = true;
      target?.scrollIntoView({ block: "start" });
    }));
  }
  const currentRoles = live?.roles ?? (role === "all" ? operationRoles : [role]);
  const allowed = (type: Command["type"]) => canOperate({
    userId: "operator", assignments: currentRoles.map(value => ({ siteId: demoSite, role: value })),
  }, type, [demoSite]);
  const canEditCatalog = allowed("catalog-add");
  function inlineCatalog(label: string, kind: CatalogKind, onSaved: (id: string) => void, commodityId?: string) {
    if (!canEditCatalog) return null;
    return <details><summary>Add {label}</summary>
      <form onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const id = field(data, "id");
        attempt(() => run({ type: "catalog-add", entry: {
          id, kind, name: field(data, "name"), source: field(data, "source"), aliases: [],
          ...(commodityId ? { commodityId } : {}),
          ...(kind === "processing-template" ? { steps: [{ code: "sort", name: "Inspect, sort and weigh", optional: false }] } : {}),
        } }, () => onSaved(id)));
      }}>
        <Input name="id" label="Catalog code" /><Input name="name" label="Name" />
        <Input name="source" label="Source" /><button>Save {label}</button>
      </form>
    </details>;
  }
  const harvests = state.lots.filter(lot => !lot.parents.length && !lot.returnInput && lot.cycleId === cycle?.id);
  const amendableHarvests = harvests.filter(lot => (lot.reportRevision ?? 0) < activeReportRevision &&
    (!cycle || lot.plotRevision === activeReport?.plotRevision));
  const lineage = box ? packageLineage(traceState, box) : [];
  const showAudit = !live || live.roles.some(item => item === "supervisor" || item === "compliance" || item === "auditor");
  const packagingCodes = activeCatalog.filter(item => item.kind === "packaging").map(item => item.id);
  const overlaps = useMemo(() => overlappingPlots([
    { id: "", name: "Original plot", boundaries: state.boundaries.plot }, ...(state.plots ?? []),
  ]), [state.boundaries.plot, state.plots]);

  return <main className={styles.workspace}>
    <div className="mb-4 flex items-center justify-between">
      <Link href="/ecosystem" className="btn-secondary">Ecosystem</Link>
      <ThemeToggle />
    </div>
    <header className={styles.hero}>
      <p className={styles.kicker}>{live ? "Fruitelligence · Farm operations" : "Fruitelligence · Local preview"}</p>
      <h1>{live?.name ?? "Farm operations"}</h1>
      {live ? <p><a href={workforce ? "/operations" : "/admin/operations"}>Change site</a> · Revision {revision} · Roles {live.roles.join(", ")}</p> : <>
      <p>Synthetic Ajwa records for manual testing. Changes stay in this browser.</p>
      <div className={styles.actions}>
        <button type="button" disabled={!loaded} onClick={() => attempt(() => store(replayOperations(exampleOperations()), "Ajwa scenario loaded. Open any workflow to inspect or continue testing."))}>Load Ajwa scenario</button>
        <button type="button" disabled={!loaded} onClick={() => {
          if (!state.events.length || window.confirm("Delete the preview changes stored in this browser?")) attempt(() => store(initialWorkflow(), "Preview reset."));
        }}>Start empty</button>
      </div>
      <label className={styles.role}>Test role
        <select value={role} onChange={event => { setRole(event.target.value as typeof role); setError(""); }}>
          <option value="all">All workflow roles</option>
          {operationRoles.map(item => <option key={item}>{item}</option>)}
        </select>
      </label>
      </>}
    </header>
    <nav className={styles.nav} aria-label="Operations workflows">
      {modules.filter(name => !["Catalog", "Trace and recall", "Audit"].includes(name)).map(name => <button type="button" key={name} aria-pressed={module === name} onClick={() => setModule(name)}>{name}</button>)}
      {(canEditCatalog || showAudit) && <details><summary>Settings</summary>
        {canEditCatalog && <button type="button" onClick={() => setModule("Catalog")}>Catalog</button>}
        {showAudit && <button type="button" onClick={() => setModule("Audit")}>Audit</button>}
      </details>}
    </nav>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    {saving && <p role="status">Saving operation…</p>}
    {!loaded ? <p>Opening local test workspace…</p> : <div className={styles.grid} aria-busy={saving}>
      {module === "Overview" && <OperationsOverview state={state} roles={currentRoles}
        open={(area, record, target) => {
          if (area === "Farms") setSelectedCycle(record);
          if (target === "receive") setReceiptTransfer(record);
          if (target === "quality") { setPrediction(undefined); setInspectionLot(record); }
          openRecord(area, target);
        }} />}
      {module === "Audit" && showAudit && <OperationsAudit endpoint={endpoint || undefined} preview={state.events} />}
      {module === "Farms" && <>
        <Section title="Farm and orchard blocks">
          <BoundaryMap farm={state.boundaries.farm.at(-1)} plot={state.boundaries.plot.at(-1)} plots={state.plots} facilities={state.facilities} onDraw={onDraw} focusedBlock={focusedBlock} preview={!liveMode} />
          <form onSubmit={event => submit(event, data => {
            const polygon = JSON.parse(boundary) as Boundary;
            const source = field(data, "source"), surveyedOn = field(data, "surveyedOn"), accuracy = field(data, "accuracy");
            const evidence = source || surveyedOn || accuracy ?
              { evidence: { source, surveyedOn, ...(accuracy ? { accuracyMetres: Number(accuracy) } : {}) } } : {};
            return site === "named" ? { type: "save-plot", plotId: field(data, "id"), name: field(data, "name"), boundary: polygon, ...evidence } :
              { type: "boundary", site, boundary: polygon, ...evidence };
          })}>
            <label>Boundary type<select value={site} onChange={event => setSite(event.target.value as typeof site)}>
              <option value="farm">Farm</option><option value="named">Orchard block</option><option value="plot">Original plot</option>
            </select></label>
            {site === "named" && <><Input name="id" label="Block code" /><Input name="name" label="Block name" /></>}
            <label>Polygon GeoJSON<textarea required rows={3} value={boundary} onChange={event => setBoundary(event.target.value)} /></label>
            <details><summary>Record boundary source and accuracy</summary>
              <Input name="source" label="Survey or imagery reference" optional />
              <Input name="surveyedOn" label="Survey date" type="date" optional />
              <label>Estimated accuracy (m)<input name="accuracy" type="number" min="0" max="10000" step="any" /></label>
            </details>
            <div className={styles.actions}>{!live && <button type="button" onClick={() => onDraw(demoBoundaries[site === "named" ? "plot" : site])}>Use example coordinates</button>}<button type="submit">Save boundary</button></div>
          </form>
          <p>Farm · {state.boundaries.farm.length} revision(s){boundarySummary(state.boundaryEvidence?.farm?.find(item => item.revision === state.boundaries.farm.length))}</p>
          <p>Original plot · {state.boundaries.plot.length} revision(s){boundarySummary(state.boundaryEvidence?.plot?.find(item => item.revision === state.boundaries.plot.length))}</p>
          {(state.plots ?? []).map(block => {
            const plantings = block.plantings ?? [];
            const cycles = (state.cycles ?? []).filter(item => item.plotId === block.id);
            const name = (id: string) => state.catalog?.find(item => item.id === id)?.name ?? id;
            return <article className="space-y-3 rounded-xl border border-border p-4" key={block.id}>
              <h3>{block.name}</h3>
              <p>{cycles.filter(item => operatorCropStage(item.stage) === "active").length} active cycles</p>
              <p>{plantings.length ? `${plantings.map(item => `${name(item.commodityId)} · ${name(item.varietyId)} (${item.trees})`).join(", ")} · ${plantings.reduce((sum, item) => sum + item.trees, 0)} trees` : "Tree count unknown"}</p>
              <div className={styles.actions}>
                <button type="button" onClick={() => setFocusedBlock(block.id)}>Show on map</button>
                {allowed("add-planting") && <button type="button" onClick={() => { setPlantingBlock(block.id); setPlantingFruit(""); setPlantingVariety(""); }}>Add planting</button>}
                {allowed("start-cycle") && <button type="button" disabled={!plantings.length} onClick={() => setRegisterBlock(block.id)}>Register cycle</button>}
              </div>
              {plantingBlock === block.id && <>
                {inlineCatalog("fruit type", "commodity", id => { setPlantingFruit(id); setPlantingVariety(""); })}
                {plantingFruit && inlineCatalog("variety", "variety", setPlantingVariety, plantingFruit)}
                <form onSubmit={event => submit(event, data => ({
                type: "add-planting", plotId: block.id, planting: { id: crypto.randomUUID(), commodityId: plantingFruit,
                  varietyId: field(data, "variety"), trees: Number(field(data, "trees")) },
              }))}>
                <label>Fruit type<select required value={plantingFruit} onChange={event => { setPlantingFruit(event.target.value); setPlantingVariety(""); }}>
                  <option value="">Choose a fruit</option>
                  {activeCatalog.filter(item => item.kind === "commodity").map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
                </select></label>
                <label>Variety<select required name="variety" value={plantingVariety} onChange={event => setPlantingVariety(event.target.value)}>
                  <option value="">Choose a variety</option>
                  {activeCatalog.filter(item => item.kind === "variety" && item.commodityId === plantingFruit)
                    .map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
                </select></label>
                <label>Number of trees<input name="trees" type="number" required min="1" step="1" /></label>
                <button>Save planting</button>
              </form></>}
              {registerBlock === block.id && <form onSubmit={event => submit(event, data => {
                const planting = plantings.find(item => item.id === field(data, "planting"));
                if (!planting) throw new Error("Choose a planting in this orchard block.");
                return { type: "start-cycle", cycleId: field(data, "id"), plotId: block.id, varietyId: planting.varietyId,
                  plantingId: planting.id, season: field(data, "season") };
              }, operation => {
                if (operation.type !== "start-cycle") return;
                setRegisterBlock("");
                setSelectedCycle(operation.cycleId);
                openRecord("Farms", "cultivation-report");
              })}>
                <Input name="id" label="Cycle code" />
                <label>Planting<select name="planting" required>{plantings.map(item =>
                  <option value={item.id} key={item.id}>{name(item.varietyId)} · {item.trees} trees</option>)}</select></label>
                <Input name="season" label="Season" /><button>Save cycle</button>
              </form>}
              {cycles.map(item => <button type="button" key={item.id} onClick={() => { setSelectedCycle(item.id); openRecord("Farms", "cultivation-report"); }}>
                {item.varietyName} · {item.season} · {operatorCropStage(item.stage)}
              </button>)}
              {allowed("add-planting") && plantings.length > 0 && <details>
                <summary>Update tree counts</summary>
                {plantings.map(planting => <form key={planting.id} onSubmit={event => submit(event, data => ({
                  type: "add-planting", plotId: block.id, planting: { ...planting, trees: Number(field(data, "trees")) },
                }))}>
                  <label>{name(planting.varietyId)} trees<input name="trees" type="number" required min="1" step="1" defaultValue={planting.trees} /></label>
                  <button>Update count</button>
                </form>)}
              </details>}
              <details><summary>Boundary details</summary>
                <p>{block.boundaries.length} saved revisions</p>
                <ol>{block.boundaries.map((boundary, index) => <li key={index}>
                  Revision {index + 1}{boundarySummary(block.evidence?.find(record => record.revision === index + 1))}
                  <pre className="overflow-auto">{JSON.stringify(boundary)}</pre>
                </li>)}</ol>
              </details>
            </article>;
          })}
          {overlaps.length > 0 && <ul className={styles.list} aria-label="Plot overlap warnings">{overlaps.map(([first, second], index) =>
            <li key={index}>{first} and {second} overlap. Review their boundaries.</li>)}</ul>}
        </Section>
        <Section id="cultivation-report" key={`report-${cycle?.id ?? "legacy"}`} title="Cultivation report">
          {cycle && <p>{cycle.varietyName} · {cycle.season} <button type="button" onClick={() => setSelectedCycle("")}>Open original cycle</button></p>}
          <p>Current status <strong>{report?.status.replaceAll("-", " ") ?? "No report"}</strong></p>
          {report && <dl><dt>Observations</dt><dd>{report.notes}</dd><dt>Treatments</dt><dd>{report.treatment}</dd>
            {report.cultivation && <><dt>Recorded origin</dt><dd>{report.cultivation.origin}</dd><dt>Field applications</dt><dd>{report.cultivation.applications.length ?
              report.cultivation.applications.map(item => `${item.appliedOn} · ${item.product} · ${item.substance} · ${item.purpose} · ${item.quantityAndUnit} · ${item.recordRef}`).join("\n") : "No treatments declared"}</dd></>}
            {report.cultivation?.measurements && <><dt>Field measurements</dt><dd><FieldMeasurementSummary values={report.cultivation.measurements} /></dd></>}
            {live && report.attachmentId && <><dt>Field evidence</dt><dd>
              <a href={`/api/${workforce ? "" : "admin/"}operations/${live.id}?attachment=${report.attachmentId}`}>Download field attachment</a>
            </dd></>}
            {report.review && <><dt>Supervisor review</dt><dd>{report.review}</dd></>}</dl>}
          {allowed("report") && report?.status !== "submitted" && <form onSubmit={event => submit(event, data => ({
            type: "report", notes: field(data, "notes"), treatment: field(data, "treatment"), ...cycleContext,
            cultivation: {
              origin: field(data, "origin"), declaration: field(data, "declaration") as "none" | "recorded",
              ...readFieldMeasurements(data),
              applications: field(data, "applications").split(/\r?\n/).filter(line => line.trim()).map(line => {
                const [substance, product, appliedOn, purpose, quantityAndUnit, recordRef, extra] = line.split("|").map(value => value.trim());
                if (extra !== undefined || !substance || !product || !appliedOn || !purpose || !quantityAndUnit || !recordRef)
                  throw new Error("Each application needs six fields separated by |.");
                return { substance, product, appliedOn, purpose, quantityAndUnit, recordRef };
              }),
            },
          }))}>
            <label>Field observations<textarea required name="notes" maxLength={4000} /></label>
            <label>Treatment notes<textarea required name="treatment" maxLength={4000} /></label>
            <Input name="origin" label="Origin jurisdiction code" value={report?.cultivation?.origin} />
            <label>Treatment declaration<select required name="declaration" defaultValue=""><option value="" disabled>Choose a declaration</option>
              <option value="none">No applications</option><option value="recorded">Applications recorded</option></select></label>
            <label>Applications<textarea name="applications" rows={3} placeholder="Substance | Product | YYYY-MM-DD | Purpose | Quantity and unit | Record reference" /></label>
            <p className="text-sm">Enter one application per line. Enter no rows for a no-treatment declaration.</p>
            <FieldMeasurementInputs />
            {live && <label>Private field evidence (optional, up to 2 MB)
              <input type="file" name="documentFile" accept=".pdf,.png,.jpg,.jpeg" /></label>}
            <button type="submit">Save draft revision</button>
          </form>}
          {allowed("submit") && report?.status === "draft" && <button type="button" onClick={() => action({ type: "submit", ...cycleContext })}>Submit for review</button>}
          {(report?.status === "draft" || report?.status === "changes-requested") && (!live || live.roles.includes("supervisor")) && <details>
            <summary>Withdraw unfinished report</summary>
            <form onSubmit={event => submit(event, data => ({ type: "withdraw-report", reason: field(data, "reason"), ...cycleContext }))}>
              <Input name="reason" label="Withdrawal reason" /><button>Withdraw report</button>
            </form>
          </details>}
          {allowed("review") && report?.status === "submitted" && <form onSubmit={event => {
            const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
            submit(event, data => ({ type: "review", approve: button?.value === "approve", reason: field(data, "reason"), ...cycleContext }));
          }}>
            <Input name="reason" label="Supervisor review notes" />
            <div className={styles.actions}><button value="approve">Approve report</button><button value="changes">Request changes</button></div>
          </form>}
        </Section>
        <Section id="crop-lifecycle" key={`stages-${cycle?.id ?? "legacy"}`} title="Crop lifecycle">
          <ol className={styles.stages}>{operatorCropStages.map(stage => <li key={stage} aria-current={stage === cropStage ? "step" : undefined}>{stage.charAt(0).toUpperCase() + stage.slice(1)}</li>)}</ol>
          {cycle && cropStage === "active" && allowed("field-observation") && <details>
            <summary>Add field observation</summary>
            <form onSubmit={event => submit(event, data => ({
              type: "field-observation", cycleId: cycle.id,
              observation: { date: field(data, "date"), evidence: field(data, "evidence"), ...readFieldMeasurements(data) },
            }))}>
              <Input name="date" label="Observation date" type="date" />
              <label>Field observation<textarea name="evidence" required maxLength={4000} /></label>
              <FieldMeasurementInputs />
              <button>Save observation</button>
            </form>
          </details>}
          {!!cycle?.observations?.length && <ul className={styles.list}>{cycle.observations.map((item, index) => <li key={index}>
            {item.date} · {item.stage.replaceAll("-", " ")} · {item.evidence}
            {item.measurements && <FieldMeasurementSummary values={item.measurements} />}</li>)}</ul>}
          {cropStage === "active" && allowed("harvest") && activeReport?.status === "approved" && <form onSubmit={event => submit(event, data => ({ type: "harvest", lot: field(data, "lot"), grams: grams(data, "weight"), date: field(data, "date"), ...cycleContext }))}>
            <Input name="lot" label="Harvest lot code" /><Input name="weight" label="Field weight (kg)" /><Input name="date" label="Harvest date" type="date" /><button>Record harvest pass</button>
          </form>}
          {cropStage === "active" && allowed("finish-harvest") && harvests.length > 0 && <button type="button"
            onClick={() => action({ type: "finish-harvest", ...cycleContext })}>Finish harvest</button>}
          {harvests.length > 0 && <p>Total harvested: {kg(harvests.reduce((sum, lot) => sum + lot.grams, 0))}</p>}
          {harvests.length > 0 && <ul className={styles.list}>{harvests.map(lot => <li key={lot.id}><button type="button" onClick={() => { setPickupLot(lot.id); openRecord("Stock", "pickup"); }}>{lot.id}</button> · {lot.date} · {kg(lot.grams)} · Boundary revision {lot.plotRevision}</li>)}</ul>}
          {activeReport?.status === "approved" && amendableHarvests.length > 0 &&
            <form onSubmit={event => submit(event, data => ({ type: "amend-harvest-evidence", lot: field(data, "lot"), reason: field(data, "reason") }))}>
              <Choice name="lot" label="Harvest with an older report" choices={amendableHarvests.map(lot => lot.id)} />
              <Input name="reason" label="Evidence amendment reason" /><button>Link latest approved report</button>
            </form>}
        </Section>
      </>}
      {module === "Catalog" && <>
        <Section title="Catalog imports">
          <p>Use the site catalog import command to validate a manifest before applying it with an authorized supervisor.</p>
          <code>npm run operations:import-catalog -- path/to/catalog.json</code>
        </Section>
        <Section title="Find reference records">
          <label>Search by name, alias or code<input value={catalogTerm} onChange={event => { setCatalogTerm(event.target.value); setCatalogPage(0); }} /></label>
          <label>Record type<select value={catalogKind} onChange={event => { setCatalogKind(event.target.value as CatalogKind | "all"); setCatalogPage(0); }}>
            <option value="all">All types</option>{catalogKinds.map(kind => <option key={kind}>{kind}</option>)}
          </select></label>
          <label className={styles.check}><input type="checkbox" checked={includeInactive} onChange={event => { setIncludeInactive(event.target.checked); setCatalogPage(0); }} />Show retired records</label>
          {filteredCatalog.length ? <ul className={styles.list}>{filteredCatalog.slice(currentCatalogPage * 10, currentCatalogPage * 10 + 10).map(item =>
            <li key={item.id}><strong>{item.name}</strong> ({item.id}) · {item.kind} · {item.source}
              {item.retired && (item.mergedInto ? ` · Merged into ${item.mergedInto}` : " · Retired")}
              {item.aliases.length > 0 && <p>Aliases {item.aliases.join(", ")}</p>}</li>)}</ul> : <p>No matching records.</p>}
          {lastCatalogPage > 0 && <div className={styles.actions}>
            <button type="button" disabled={currentCatalogPage === 0} onClick={() => setCatalogPage(currentCatalogPage - 1)}>Previous</button>
            <span>Page {currentCatalogPage + 1} of {lastCatalogPage + 1}</span>
            <button type="button" disabled={currentCatalogPage === lastCatalogPage} onClick={() => setCatalogPage(currentCatalogPage + 1)}>Next</button>
          </div>}
        </Section>
        <Section title="Add catalog record">
          <form onSubmit={event => submit(event, data => ({
            type: "catalog-add",
            entry: {
              id: field(data, "id"), kind: newCatalogKind, name: field(data, "name"), source: field(data, "source"),
              aliases: field(data, "aliases").split(",").map(item => item.trim()).filter(Boolean),
              ...(newCatalogKind === "processing-template" ? { steps: field(data, "steps").split(/\r?\n/).filter(line => line.trim()).map(line => {
                const [code, name, optional, extra] = line.split("|").map(item => item.trim());
                if (!code || !name || !["required", "optional"].includes(optional) || extra !== undefined)
                  throw new Error("Enter each step as code | name | required or optional.");
                return { code, name, optional: optional === "optional" };
              }) } : {}),
            },
          }))}>
            <label>Type<select value={newCatalogKind} onChange={event => setNewCatalogKind(event.target.value as CatalogKind)}>
              {catalogKinds.map(kind => <option key={kind}>{kind}</option>)}
            </select></label>
            <Input name="id" label="Stable code" /><Input name="name" label="Display name" /><Input name="source" label="Provenance or SOP version reference" />
            <Input name="aliases" label="Aliases (comma separated, optional)" optional />
            {newCatalogKind === "processing-template" && <label>Ordered processing steps<textarea name="steps" required rows={5}
              placeholder="intake | Intake inspection | required" /></label>}
            <button>Add record</button>
          </form>
        </Section>
        {allowed("catalog-link-variety") && activeCatalog.some(item => item.kind === "variety" && !item.commodityId) &&
          <Section title="Link existing varieties">
            <form onSubmit={event => submit(event, data => ({
              type: "catalog-link-variety", entryId: field(data, "variety"), commodityId: field(data, "fruit"),
            }))}>
              <Choice name="variety" label="Unlinked variety" choices={activeCatalog.filter(item => item.kind === "variety" && !item.commodityId).map(item => item.id)} />
              <Choice name="fruit" label="Fruit type" choices={activeCatalog.filter(item => item.kind === "commodity").map(item => item.id)} />
              <button>Link variety</button>
            </form>
          </Section>}
        <Section title="Retire or merge a record">
          <form onSubmit={event => submit(event, data => {
            const target = field(data, "target");
            const common = { entryId: field(data, "entry"), reason: field(data, "reason") };
            return target ? { type: "catalog-merge", targetId: target, ...common } : { type: "catalog-retire", ...common };
          })}>
            <Choice name="entry" label="Active record code" choices={activeCatalog.map(item => item.id)} />
            <label>Merge target<select name="target"><option value="">Retire without merging</option>
              {activeCatalog.filter(item => item.kind !== "processing-template").map(item => <option key={item.id} value={item.id}>{item.name} ({item.id})</option>)}
            </select></label>
            <Input name="reason" label="Reason" /><button>Save catalog change</button>
          </form>
        </Section>
      </>}
      {module === "Stock" && <>
        <Section title="Facilities and bins">
          <form onSubmit={event => submit(event, data => {
            const longitude = field(data, "longitude"), latitude = field(data, "latitude");
            if (!!longitude !== !!latitude) throw new Error("Enter both coordinates for a facility pin.");
            return { type: "facility", facility: {
              id: field(data, "id"), name: field(data, "name"), kind: field(data, "kind") as Facility["kind"],
              ...(longitude && latitude ? { position: [Number(longitude), Number(latitude)] as [number, number] } : {}),
            } };
          })}>
            <Input name="id" label="Facility code" /><Input name="name" label="Facility name" />
            <Choice name="kind" label="Type" choices={["warehouse", "packing", "collection"]} />
            <Input name="longitude" label="Longitude (optional)" optional /><Input name="latitude" label="Latitude (optional)" optional />
            <button>Register facility</button>
          </form>
          <form onSubmit={event => submit(event, data => ({ type: "storage-bin", bin: { id: field(data, "id"), name: field(data, "name"), facility: field(data, "facility") } }))}>
            <Choice name="facility" label="Storage facility" choices={(state.facilities ?? []).filter(item => item.kind !== "collection").map(item => item.id)} />
            <Input name="id" label="Bin code" /><Input name="name" label="Bin name" /><button>Add storage bin</button>
          </form>
          {(state.facilities ?? []).map(item => <p key={item.id}><strong>{item.name}</strong> ({item.id}) · {item.kind} · {(state.bins ?? []).filter(bin => bin.facility === item.id).map(bin => bin.name).join(", ") || "No bins"}</p>)}
        </Section>
        <Section title="Stock by lot">
          {state.lots.length ? <div className={styles.table}><table><thead><tr><th>Lot</th>{stockColumns.map(location => <th key={location}>{location}</th>)}<th>Reconciliation</th></tr></thead>
            <tbody>{state.lots.map(lot => {
              const check = reconcileLot(state, lot);
              return <tr key={lot.id}><th scope="row">{lot.id}
                {balance(state, lot.id, "field") > 0 && <> <button type="button" onClick={() => { setPickupLot(lot.id); openRecord("Stock", "pickup"); }}>Pickup</button></>}
                {storage.some(location => balance(state, lot.id, location) > 0) && <> <button type="button" onClick={() => { setProcessLot(lot.id); openRecord("Processing", "start-run"); }}>Process</button></>}
                {allowed("relocate") && storage.some(location => balance(state, lot.id, location) > 0) && <> <button type="button"
                  onClick={() => { setStockLot(lot.id); openRecord("Stock", "stock-correct"); }}>Move stock</button></>}
                {allowed("record-count") && !lot.returnInput && !lot.pendingStorage && lot.quality?.decision !== "hold" && <> <button type="button"
                  onClick={() => { setStockLot(lot.id); openRecord("Stock", "stock-count"); }}>Record count</button></>}
                <button type="button" onClick={() => { setStockLot(lot.id); openRecord("Stock", "stock-history"); }}>History</button>
              </th>{stockColumns.map(location => <td key={location}>{kg(balance(state, lot.id, location))}</td>)}
                <td>{check.difference || check.negativeLocations.length ? `Review · ${kg(check.difference)} difference` : "Balanced"}</td></tr>;
            })}</tbody></table></div> : <p>Record a harvest to create a lot.</p>}
        </Section>
        <Section id="pickup" title="Record pickup">
          <form key={pickupLot} onSubmit={event => submit(event, data => ({
            type: "pickup", lot: field(data, "lot"), grams: grams(data, "weight"),
            transfer: {
              reference: field(data, "reference"), destination: field(data, "destination"), carrier: field(data, "carrier"),
              ...(field(data, "vehicle") ? { vehicle: field(data, "vehicle") } : {}),
            },
          }), operation => {
            if (operation.type !== "pickup" || !operation.transfer) return;
            setReceiptTransfer(operation.transfer.reference);
            openRecord("Stock", "receive");
          })}>
            <Choice name="lot" label="Harvest lot" value={pickupLot} choices={lots.filter(lot => balance(state, lot, "field") > 0)} />
            <Input name="weight" label="Pickup weight (kg)" value={pickupLot ? String(balance(state, pickupLot, "field") / 1000) : undefined} /><Input name="reference" label="Unique transfer reference" />
            <Choice name="destination" label="Destination facility" choices={(state.facilities ?? []).filter(item => item.kind !== "collection").map(item => item.id)} />
            <Input name="carrier" label="Carrier" /><Input name="vehicle" label="Vehicle or seal reference (optional)" optional />
            <button>Move into transit</button>
          </form>
        </Section>
        <Section id="receive" title="Post warehouse receipt">
          <form key={transfer?.reference ?? "legacy"} onSubmit={event => submit(event, data => ({
            type: "receipt", receiptRef: field(data, "receiptRef"), lot: transfer?.lot ?? field(data, "lot"),
            accepted: grams(data, "accepted"), rejected: grams(data, "rejected"), storage: field(data, "storage"),
            ...(transfer ? { transferRef: transfer.reference } : {}),
          }))}>
            {transfer ? <p>{transfer.lot} · {transfer.destination} · {kg(transferOutstanding(transfer))} in transit</p>
              : <Choice name="lot" label="Legacy in-transit lot" choices={lots.filter(lot => balance(state, lot, "transit") > 0)} />}
            <Input name="receiptRef" label="Unique receipt line reference" />
            <Input name="accepted" label="Accepted (kg)" value={String((transfer ? transferOutstanding(transfer) : 0) / 1000)} />
            <details><summary>Rejections and partial receipts</summary><Input name="rejected" label="Rejected (kg)" value="0" /></details>
            <Choice name="storage" label="Receiving bin" choices={transfer ? receivingBins : storage}
              value={receivingBins.length === 1 ? receivingBins[0] : ""} /><button>Post receipt</button>
          </form>
        </Section>
        {(state.transfers ?? []).length > 0 && <Section title="Transfer history">
          <ul className={styles.list}>{state.transfers?.map(item => <li key={item.reference}>
            <strong>{item.reference}</strong> · {item.lot} · {item.destination} · {item.carrier}
            <p>Dispatched {kg(item.grams)} · Accepted {kg(item.accepted)} · Rejected {kg(item.rejected)} · Outstanding {kg(transferOutstanding(item))}</p>
            {transferOutstanding(item) > 0 && <button type="button" onClick={() => { setReceiptTransfer(item.reference); openRecord("Stock", "receive"); }}>Receive</button>}
            {item.shortage && <p>Closed with {kg(item.shortage.grams)} missing · {item.shortage.reason}</p>}
            {transferOutstanding(item) > 0 && (!live || live.roles.includes("supervisor")) && <details>
              <summary>Close with a confirmed shortage</summary>
              <form onSubmit={event => submit(event, data => ({
                type: "close-transfer", transferRef: item.reference, outstandingGrams: transferOutstanding(item), reason: field(data, "reason"),
              }))}><Input name="reason" label="Shortage evidence or reason" /><button>Post shortage and close</button></form>
            </details>}
          </li>)}</ul>
        </Section>}
        <Section id="stock-correct" title="Relocate and correct storage">
          <form key={stockLot} onSubmit={event => submit(event, data => ({ type: "relocate", lot: field(data, "lot"), from: field(data, "from"), to: field(data, "to"), grams: grams(data, "weight"), reason: field(data, "reason") }))}>
            <Choice name="lot" label="Lot" value={stockLot} choices={lots.filter(lot => storage.some(location => balance(state, lot, location) > 0))} />
            <Choice name="from" label="From location" choices={storage.filter(location => !stockLot || balance(state, stockLot, location) > 0)} /><Choice name="to" label="To location" choices={storage} />
            <Input name="weight" label="Weight (kg)" /><Input name="reason" label="Reason" /><button>Post relocation</button>
          </form>
          {!!reversibleMoves.length && <form onSubmit={event => submit(event, data => ({ type: "reverse-move", movement: field(data, "movement"), reason: field(data, "reason") }))}>
            <label>Relocation<select required name="movement" defaultValue=""><option value="" disabled>Choose a relocation</option>
              {reversibleMoves.filter(move => !stockLot || move.lot === stockLot).map(move => <option key={move.id} value={move.id}>{move.lot} · {kg(move.grams)} · {move.from} to {move.to}</option>)}
            </select></label>
            <Input name="reason" label="Correction reason" /><button>Post reversal</button>
          </form>}
        </Section>
        <Section id="stock-count" title="Physical stock counts">
          <p>Record the measured stock. A supervisor reviews the discrepancy before it changes the ledger.</p>
          <form key={stockLot} onSubmit={event => submit(event, data => ({
            type: "record-count", reference: field(data, "reference"), lot: field(data, "lot"),
            location: field(data, "location"), observed: grams(data, "observed"), evidence: field(data, "evidence"),
          }))}>
            <Choice name="lot" label="Counted lot" value={stockLot} choices={state.lots.filter(lot => !lot.returnInput && !lot.pendingStorage && lot.quality?.decision !== "hold").map(lot => lot.id)} />
            <Choice name="location" label="Counted storage location" choices={storage} />
            <Input name="reference" label="Unique count reference" /><Input name="observed" label="Measured stock (kg)" />
            <Input name="evidence" label="Count sheet or inspection reference" /><button>Submit count</button>
          </form>
          {(state.stockCounts ?? []).slice().reverse().map(count => {
            const stale = count.lastMovement !== lastStockMovement(state, count.lot, count.location);
            return <details id={`count-${count.reference}`} key={count.reference}>
              <summary>{count.reference} · {count.lot} · {count.status}</summary>
              <p>{count.location} · Booked {kg(count.expected)} · Measured {kg(count.observed)} · Difference {kg(count.observed - count.expected)}</p>
              <p>Evidence {count.evidence}{count.reviewReason && ` · Review ${count.reviewReason}`}</p>
              {count.status === "pending" && <form onSubmit={event => {
                const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
                submit(event, data => ({
                  type: "review-count", reference: count.reference, decision: button?.value === "approve" ? "approve" : "reject",
                  reason: field(data, "reason"),
                }));
              }}>
                {stale && <p role="status">Stock moved after this count. Reject it and record a fresh count.</p>}
                <Input name="reason" label="Review reason" />
                <div className={styles.actions}><button value="approve" disabled={stale}>Approve adjustment</button><button value="reject">Reject count</button></div>
              </form>}
            </details>;
          })}
        </Section>
        {handoff && <Section title="Inventory handoff">
          <p>{handoff.pending} pending · {handoff.acknowledged} acknowledged</p>
          <button type="button" disabled={refreshingHandoff || saving} onClick={() => void refreshHandoff()}>Refresh handoff</button>
        </Section>}
        <Section id="stock-history" title={stockLot ? `Movement history · ${stockLot}` : "Movement history"}>
          {stockLot && <button type="button" onClick={() => setStockLot("")}>Show all movements</button>}
          {state.movements.length ? <ul className={styles.list}>{state.movements.filter(move => !stockLot || move.lot === stockLot).reverse().map(move => <li key={move.id}><strong>{move.lot}</strong> · {kg(move.grams)} from {move.from} to {move.to}{move.reverses && " · Reversal"}{move.reason && ` · ${move.reason}`}</li>)}</ul> : <p>No movements posted.</p>}
        </Section>
      </>}
      {module === "Processing" && <>
        <Section id="start-run" title="Open a processing run">
          {processLot && <p>Source batch: {processLot}</p>}
          {inlineCatalog("processing template", "processing-template", setInlineTemplate)}
          <form key={inlineTemplate} onSubmit={event => submit(event, data => ({ type: "start-run", run: field(data, "id"), templateId: field(data, "template"), line: field(data, "line"),
            ...(processLot ? { sourceLot: processLot } : {}),
          }), operation => { if (operation.type === "start-run") openRecord("Processing", `run-${operation.run}`); })}>
            <Input name="id" label="Processing run code" />
            <Choice name="template" label="Template" value={inlineTemplate} choices={activeCatalog.filter(item => item.kind === "processing-template").map(item => item.id)} />
            <Input name="line" label="Processing line or equipment" /><button>Open run</button>
          </form>
        </Section>
        {runs.map(run => {
          const next = run.steps[run.records.length];
          return <Section id={`run-${run.id}`} key={run.id} title={`Processing run ${run.id}`}>
            <p>{run.templateName} · {run.templateSource} · {run.line}</p>
            <ol className={styles.list}>{run.steps.map((step, i) => <li key={step.code}>
              <strong>{step.name}</strong> · {run.records[i]?.result ?? "Pending"}
              {run.records[i] && <p>{run.records[i].evidence}</p>}
            </li>)}</ol>
            {next && <form key={next.code} onSubmit={event => submit(event, data => ({
              type: "run-step", run: run.id, step: next.code, result: field(data, "result") as "done" | "skipped", evidence: field(data, "evidence"),
            }))}>
              <Choice name="result" label={next.name} choices={next.optional ? ["done", "skipped"] : ["done"]} />
              <label>Measurements, observations or skip reason<textarea name="evidence" required rows={2} maxLength={4000} /></label>
              <button>Record step</button>
            </form>}
            {!next && <p>{run.doneAt ? `Finalized · ${kg(run.loss ?? 0)} documented loss` : "All steps recorded. Ready to finalize."}</p>}
            {!run.doneAt && !next && <button type="button" onClick={() => { setProcessRun(run.id); setProcessLot(run.sourceLot ?? ""); setProcessingBalance(undefined); openRecord("Processing", "finalize-run"); }}>Finalize run</button>}
            {run.doneAt && <dl>
              <dt>Input lots</dt><dd>{run.inputs?.map(item => `${item.lot} (${kg(item.grams)})`).join(", ")}</dd>
              <dt>Output lots</dt><dd>{run.outputs?.map(item => `${item.lot} (${kg(item.grams)})`).join(", ")}</dd>
            </dl>}
          </Section>;
        })}
        <Section id="finalize-run" title="Finish a processing run">
          <form key={`${processRun}-${processLot}`} onChange={event => {
            const data = new FormData(event.currentTarget);
            const sum = (prefix: string) => [...data].filter(([name]) => name.startsWith(prefix))
              .reduce((total, [, value]) => total + (Number(value) || 0) * 1000, 0);
            setProcessingBalance({ input: sum("inputWeight"), output: sum("outputWeight"), loss: sum("loss") });
          }} onSubmit={event => submit(event, data => ({
            type: "process",
            run: field(data, "run"),
            inputs: Array.from({ length: inputRows }, (_, index) => ({
              lot: field(data, `inputLot${index}`), grams: grams(data, `inputWeight${index}`), storage: field(data, `inputStorage${index}`),
            })),
            outputs: Array.from({ length: outputRows }, (_, index) => ({
              lot: field(data, `outputLot${index}`), grams: grams(data, `outputWeight${index}`),
              grade: field(data, `outputGrade${index}`), storage: field(data, `outputStorage${index}`),
            })),
            loss: grams(data, "loss"), note: field(data, "note"),
          }))}>
            <Choice name="run" label="Ready run" value={processRun} choices={runs.filter(run => !run.doneAt && run.records.length === run.steps.length).map(run => run.id)} />
            {Array.from({ length: inputRows }, (_, index) => <fieldset className={styles.evidenceGroup} key={index}>
              <legend>Input {index + 1}</legend>
              <Choice name={`inputLot${index}`} label="Batch" value={index === 0 ? processLot : ""} choices={lots} />
              <Choice name={`inputStorage${index}`} label="Storage location" choices={[...storage, "return-rework"]} />
              <Input name={`inputWeight${index}`} label="Input weight (kg)" />
            </fieldset>)}
            <button type="button" onClick={() => setInputRows(inputRows + 1)}>Add input</button>
            {inputRows > 1 && <button type="button" onClick={() => setInputRows(inputRows - 1)}>Remove last input</button>}
            {Array.from({ length: outputRows }, (_, index) => <fieldset className={styles.evidenceGroup} key={index}>
              <legend>Output {index + 1}</legend>
              <Input name={`outputLot${index}`} label="New batch code" />
              <Input name={`outputWeight${index}`} label="Output weight (kg)" />
              <Input name={`outputGrade${index}`} label="Grade" />
              <Choice name={`outputStorage${index}`} label="Storage location" choices={storage} />
            </fieldset>)}
            <button type="button" onClick={() => setOutputRows(outputRows + 1)}>Add output</button>
            {outputRows > 1 && <button type="button" onClick={() => setOutputRows(outputRows - 1)}>Remove last output</button>}
            <Input name="loss" label="Documented loss (kg)" value="0" />
            {processingBalance && <p role="status">
              {kg(processingBalance.input)} input · {kg(processingBalance.output)} output · {kg(processingBalance.loss)} loss
              {Math.abs(processingBalance.input - processingBalance.output - processingBalance.loss) > 0.01 && " · Weights do not balance"}
            </p>}
            <label>Grading and sorting notes<textarea required name="note" /></label><button>Finalize and reconcile</button>
          </form>
        </Section>
        <Section id="quality" title="Quality release">
          <p>Record the human inspection and its evidence. Model predictions can be attached as supporting observations.</p>
          <form onSubmit={event => submit(event, data => {
            const name = field(data, "model"), version = field(data, "version"), confidence = field(data, "confidence"), evidenceRef = field(data, "modelEvidence");
            if (prediction && (name || version || confidence || evidenceRef)) throw new Error("Use the attached prediction or the manual model fields.");
            if ((name || version || confidence || evidenceRef) && (!name || !version || !confidence || !evidenceRef))
              throw new Error("Complete all model evidence fields when attaching a prediction.");
            return { type: "review-quality", lot: field(data, "lot"), review: {
              decision: field(data, "decision") as "hold" | "pass", reference: field(data, "reference"), notes: field(data, "notes"),
              ...readQualityMeasurements(data),
              ...(prediction ? { model: prediction } : name ? { model: { name, version, confidencePercent: Number(confidence), evidenceRef } } : {}),
            } };
          })}>
            <label>Processed lot awaiting review<select required name="lot" value={inspectionLot} onChange={event => {
              setPrediction(undefined);
              setInspectionLot(event.target.value);
            }}>
              <option value="">Choose a lot</option>
              {state.lots.filter(lot => !lot.returnInput && lot.parents.length && lot.quality?.decision !== "pass").map(lot => <option key={lot.id}>{lot.id}</option>)}
            </select></label>
            <Choice name="decision" label="Reviewer decision" choices={["hold", "pass"]} />
            <Input name="reference" label="Inspection report reference" />
            <label>Grade, defects, moisture or inspection notes<textarea name="notes" required rows={2} maxLength={4000} /></label>
            <details><summary>Inspection measurements</summary><QualityMeasurementInputs /></details>
            <details><summary>Attach model observation</summary>
              {inspectionLot && <DateVarietyObservation key={inspectionLot} onPrediction={setPrediction} />}
              {prediction && <button type="button" onClick={() => setPrediction(undefined)}>Clear attached prediction</button>}
              <Input name="model" label="Model name" optional /><Input name="version" label="Model version" optional />
              <Input name="confidence" label="Confidence percentage" optional /><Input name="modelEvidence" label="Prediction evidence reference" optional />
            </details>
            {live && <label>Private inspection attachment (optional, up to 2 MB)
              <input type="file" name="documentFile" accept=".pdf,.png,.jpg,.jpeg" /></label>}
            <button>Record quality decision</button>
          </form>
          <ul className={styles.list}>{state.lots.filter(lot => lot.parents.length).map(lot =>
            <li key={lot.id}><strong>{lot.id}</strong> · {lot.grade} · {lot.quality?.decision ?? "Awaiting review"}
              {lot.quality?.decision === "pass" ? <button type="button" onClick={() => { setPackLot(lot.id); openRecord("Processing", "pack"); }}>Pack</button>
                : <button type="button" onClick={() => { setPrediction(undefined); setInspectionLot(lot.id); openRecord("Processing", "quality"); }}>Review quality</button>}
              {lot.quality && <p>{lot.quality.reference} · {lot.quality.notes}</p>}
              {lot.quality?.measurements && <QualityMeasurementSummary values={lot.quality.measurements} />}
              {live && lot.quality?.attachmentId &&
                <a href={`/api/${workforce ? "" : "admin/"}operations/${live.id}?attachment=${lot.quality.attachmentId}`}>Download inspection attachment</a>}
              {lot.quality?.model && <p>Model evidence · {lot.quality.model.predictedVariety && `${lot.quality.model.predictedVariety} · `}{lot.quality.model.name} {lot.quality.model.version} · {lot.quality.model.confidencePercent}% · {lot.quality.model.evidenceRef}</p>}</li>)}</ul>
        </Section>
        <Section id="pack" title="Pack a box">
          {inlineCatalog("packaging type", "packaging", setInlinePackaging)}
          <form key={`${packLot}-${inlinePackaging}`} onSubmit={event => submit(event, data => ({
            type: "pack", lot: field(data, "lot"), serial: field(data, "serial"), grams: grams(data, "weight"), storage: field(data, "storage"),
            packing: packingFrom(data),
          }))}>
            <Choice name="lot" label="Released processed lot" value={packLot} choices={state.lots.filter(lot => lot.parents.length && lot.quality?.decision === "pass" && storage.some(location => balance(state, lot.id, location) > 0)).map(lot => lot.id)} />
            <Choice name="storage" label="Source storage location" choices={storage} />
            <Input name="weight" label="Net weight (kg)" /><PackingFields codes={packagingCodes} selected={inlinePackaging} /><button>Record package</button>
          </form>
          <details>
            <summary>Pack a box from multiple lots</summary>
            <form onSubmit={event => submit(event, data => {
              const contents = allocations(field(data, "contents")).map(([lot, weight, storage]) => ({
                lot, grams: toGrams(weight), ...(storage ? { storage } : {}),
              }));
              if (contents.length < 2) throw new Error("Enter at least two source lots.");
              return { type: "pack-mixed", serial: field(data, "serial"), contents, packing: packingFrom(data) };
            })}>
              <label>Contents<textarea name="contents" rows={3} required placeholder="Lot code, kg, storage location" /></label>
              <p>Enter one released lot per line. Leave the location blank for the default warehouse.</p>
              <PackingFields codes={packagingCodes} /><button>Record mixed-lot package</button>
            </form>
          </details>
          {state.packages.length > 0 && <ul className={styles.list}>{state.packages.map(item => <li key={item.serial}>
            {item.serial} · {packageContents(item).map(content => `${content.lot} (${kg(content.grams)})`).join(", ")} · {kg(item.grams)} total{item.recalled && " · Recalled"}
            {!item.recalled && !item.returnedAt && !assignedShipment(state, item.serial) && allowed("shipment") && <button type="button"
              onClick={() => { setShipmentBox(item.serial); openRecord("Shipments", "create-shipment"); }}>Create consignment</button>}
          </li>)}</ul>}
        </Section>
      </>}
      {module === "Shipments" && <>
        {state.packages.some(item => item.returnedAt) && <Section title="Review returned packages">
          <p>Record the inspection and either discard the package or create a linked lot for rework. Rework output still requires a quality release.</p>
          {state.packages.filter(item => item.returnedAt).map(item => <details key={item.serial}>
            <summary>{item.serial} · {item.returnDisposition?.decision ?? "Awaiting disposition"}</summary>
            {item.returnDisposition ? <p>{item.returnDisposition.evidence}{item.returnDisposition.reworkLot && ` · Rework lot ${item.returnDisposition.reworkLot}`}</p> :
              <form onSubmit={event => submit(event, data => ({
                type: "review-return", serial: item.serial, evidence: field(data, "evidence"),
                disposition: field(data, "decision") === "rework" ? { decision: "rework", lot: field(data, "lot") } : { decision: "discard" },
              }))}>
                <Choice name="decision" label="Disposition" choices={item.recalled ? ["discard"] : ["discard", "rework"]} />
                <Input name="lot" label="New lot code for rework" optional />
                <Input name="evidence" label="Inspection reference" /><button>Record disposition</button>
              </form>}
          </details>)}
        </Section>}
        <Section id="create-shipment" title="Create consignment">
          <form key={shipmentBox} onSubmit={event => submit(event, data => ({ type: "shipment", shipment: field(data, "id"), destination: field(data, "destination"), boxes: data.getAll("box").map(String) }))}>
            <Input name="id" label="Consignment code" /><Input name="destination" label="Destination" />
            <fieldset><legend>Eligible packages</legend>
              {state.packages.filter(item => !item.recalled && !item.returnedAt && !assignedShipment(state, item.serial)).map(item => <label key={item.serial} className={styles.check}><input type="checkbox" name="box" value={item.serial} defaultChecked={shipmentBox === item.serial} />{item.serial}</label>)}
            </fieldset><button>Create draft</button>
          </form>
        </Section>
        {state.shipments.map(shipment => <Section id={`shipment-${shipment.id}`} key={shipment.id} title={shipment.id}>
          <p>{shipment.destination} · <strong>{shipment.state}</strong></p>
          <ul>{shipment.boxes.map(packageSerial => <li key={packageSerial}>
            <button type="button" onClick={() => { setSerial(packageSerial); openRecord("Trace and recall", "package-trace"); }}>
              {packageSerial} · Trace and QR
            </button>
          </li>)}</ul>
          {!live && ["ready", "dispatched", "delivered"].includes(shipment.state) && <ConsignmentLabel id={shipment.id} />}
          {live && ["ready", "dispatched", "delivered", "returned"].includes(shipment.state) && (() => {
            const label = labels.find(item => item.scope === "consignment" && item.serial === shipment.id);
            return label ? <>
              <ConsignmentLabel key={label.token} id={shipment.id} token={label.token} />
              {live.roles.includes("compliance") && <button type="button" onClick={() => {
                if (window.confirm("Revoke the public consignment label?")) action({ type: "revoke-label", serial: shipment.id, scope: "consignment" });
              }}>Revoke consignment label</button>}
            </> : live.roles.includes("compliance") && shipment.state !== "returned" && <form onSubmit={event => submit(event, data => ({
              type: "replace-label", serial: shipment.id, reason: field(data, "reason"), scope: "consignment",
            }))}><Input name="reason" label="Label issuance reason" /><button>Issue consignment label</button></form>;
          })()}
          {shipment.shipping && <p>{shipment.shipping.carrier} · Planned {shipment.shipping.dispatchDate} · Packing reference {shipment.shipping.documentRef}</p>}
          {shipment.cancellationReason && <p>Cancellation · {shipment.cancellationReason}</p>}
          {shipment.deliveryRef && <p>Delivery reference · {shipment.deliveryRef}</p>}
          <details>
            <summary>Consignment documents</summary>
            {shipment.documents?.length ? <ul className={styles.list}>{shipment.documents.map(document =>
              <li key={document.code}><strong>{document.code}</strong> · {document.reference} · {document.issuer} · Issued {document.issuedOn}
                {document.expiresOn && ` · Expires ${document.expiresOn}`}
                {live && document.attachmentId && live.roles.some(role => ["dispatch", "compliance", "supervisor", "auditor"].includes(role)) &&
                  <a href={`/api/${workforce ? "" : "admin/"}operations/${live.id}?attachment=${document.attachmentId}`}>Download attachment</a>}</li>)}</ul> : <p>No documents registered.</p>}
            {(shipment.state === "draft" || shipment.state === "ready") && <>
              <form onSubmit={event => submit(event, data => ({
                type: "shipment-document", shipment: shipment.id, document: {
                  code: field(data, "code"), reference: field(data, "reference"), issuer: field(data, "issuer"),
                  issuedOn: field(data, "issuedOn"), ...(field(data, "expiresOn") ? { expiresOn: field(data, "expiresOn") } : {}),
                },
              }))}>
                <Input name="code" label="Document requirement code" /><Input name="reference" label="Document reference" />
                <Input name="issuer" label="Issuer" /><Input name="issuedOn" label="Issue date" type="date" />
                <Input name="expiresOn" label="Expiration date (optional)" type="date" optional />
                {live && <label>Private attachment (optional, up to 2 MB)
                  <input type="file" name="documentFile" accept=".pdf,.png,.jpg,.jpeg" /></label>}
                <button>Add or replace document</button>
              </form>
              {!!shipment.documents?.length && <form onSubmit={event => submit(event, data => ({
                type: "withdraw-shipment-document", shipment: shipment.id, code: field(data, "code"), reason: field(data, "reason"),
              }))}>
                <Choice name="code" label="Document to withdraw" choices={shipment.documents.map(document => document.code)} />
                <Input name="reason" label="Withdrawal reason" /><button>Withdraw document</button>
              </form>}
            </>}
          </details>
          {(shipment.state === "draft" || shipment.state === "ready") && <details>
            <summary>Shipping details</summary>
            <p>Changing shipping details requires reassessment before release.</p>
            <form onSubmit={event => submit(event, data => ({
              type: "shipping-details", shipment: shipment.id, shipping: {
                consignee: field(data, "consignee"), carrier: field(data, "carrier"), dispatchDate: field(data, "dispatchDate"),
                documentRef: field(data, "documentRef"), ...(field(data, "seal") ? { seal: field(data, "seal") } : {}),
              },
            }))}>
              <Input name="consignee" label="Consignee" value={shipment.shipping?.consignee} />
              <Input name="carrier" label="Carrier" value={shipment.shipping?.carrier} />
              <Input name="dispatchDate" label="Planned dispatch date" type="date" value={shipment.shipping?.dispatchDate} />
              <Input name="documentRef" label="Packing document reference" value={shipment.shipping?.documentRef} />
              <Input name="seal" label="Vehicle or seal reference (optional)" value={shipment.shipping?.seal} optional />
              <button>Save shipping details</button>
            </form>
          </details>}
          {shipment.clearance && <p role="status">Clearance <strong>{({ pass: "Pass", hold: "Hold for review", blocked: "Blocked" })[shipment.clearance]}</strong> · {shipment.reason}</p>}
          {shipment.state === "draft" && !live && <form onSubmit={event => submit(event, data => ({
            type: "evaluate", shipment: shipment.id, evidence: field(data, "evidence") as "complete" | "missing" | "violation",
          }))}><Choice name="evidence" label="Synthetic evidence scenario" choices={["missing", "complete", "violation"]} /><button>Evaluate clearance</button></form>}
          {live && (shipment.state === "draft" || shipment.state === "ready") && <details>
            <summary>Submit compliance evidence</summary>
            <p>Use a published rule version and evidence for the source harvests and packaged lots in this shipment. The server checks the destination, lineage, lab results and required documents.</p>
            <ClearanceForm
              registeredDocuments={shipment.documents !== undefined}
              lots={[...new Set(state.packages.filter(box => shipment.boxes.includes(box.serial)).flatMap(box => packageContents(box).map(item => item.lot)))]}
              roots={shipmentRoots(state, shipment)
                .map(lot => {
                  const cultivation = state.reports[(lot.reportRevision ?? 0) - 1]?.cultivation;
                  return { lot: lot.id, origin: cultivation?.origin, applications: cultivation?.applications };
                })}
              onSubmit={(evidence, file) => void runLive({ type: "assess", shipment: shipment.id, evidence }, file)}
              onError={message => { setError(message); setNotice(""); }}
            />
          </details>}
          {live && shipment.assessment?.attachmentId &&
            <a href={`/api/${workforce ? "" : "admin/"}operations/${live.id}?attachment=${shipment.assessment.attachmentId}`}>Download assessment attachment</a>}
          {shipment.assessment && <ul className={styles.list}>{shipment.assessment.findings.map((finding, index) =>
            <li key={index}><strong>{finding.code.replaceAll("_", " ")}</strong> · {finding.subject} · {finding.resolution}
              {finding.sources.length > 0 && <p>{finding.sources.join(" · ")}</p>}</li>)}</ul>}
          <div className={styles.actions}>
            {shipment.state === "draft" && <button type="button" disabled={shipment.clearance !== "pass" || (!!live && !shipment.shipping)} onClick={() => action({ type: "release", shipment: shipment.id })}>Release for dispatch</button>}
            {shipment.state === "ready" && <button type="button" onClick={() => action({ type: "dispatch", shipment: shipment.id })}>Post dispatch</button>}
          </div>
          {shipment.state === "dispatched" && <form onSubmit={event => submit(event, data => ({ type: "deliver", shipment: shipment.id, reference: field(data, "reference") }))}>
            <Input name="reference" label="Delivery evidence reference" /><button>Confirm delivery</button>
          </form>}
          {(shipment.state === "draft" || shipment.state === "ready") && <details>
            <summary>Cancel consignment</summary>
            <form onSubmit={event => submit(event, data => ({ type: "cancel-shipment", shipment: shipment.id, reason: field(data, "reason") }))}>
              <Input name="reason" label="Cancellation reason" /><button>Cancel and free package allocations</button>
            </form>
          </details>}
          {(shipment.state === "dispatched" || shipment.state === "delivered") && <details>
            <summary>Receive returned packages</summary>
            <form onSubmit={event => submit(event, data => ({ type: "return-packages", shipment: shipment.id, boxes: data.getAll("box").map(String), reason: field(data, "reason") }))}>
              <fieldset><legend>Packages received</legend>{state.packages.filter(item => shipment.boxes.includes(item.serial) && !item.returnedAt)
                .map(item => <label key={item.serial} className={styles.check}><input type="checkbox" name="box" value={item.serial} />{item.serial}</label>)}</fieldset>
              <Input name="reason" label="Return reason" /><button>Receive into quarantine</button>
            </form>
          </details>}
        </Section>)}
      </>}
      {module === "Trace and recall" && <>
        <Section id="package-trace" title="Package trace">
          <label>Package serial<select value={serial} onChange={event => setSerial(event.target.value)}>
            <option value="">Choose a package</option>
            {traceState.packages.map(item => <option key={item.serial}>{item.serial}</option>)}
          </select></label>
          {serial && !box && <p>This package is unavailable in this browser’s preview data.</p>}
          {sampleTrace && <p>Completed Ajwa demo trace. This sample is separate from your browser records.</p>}
          {box && <><p><strong>{box.serial}</strong>{!live && " · Ajwa"} · {kg(box.grams)}{box.recalled && " · Recalled"}
            {box.returnedAt && (box.returnDisposition ? ` · Returned and reviewed (${box.returnDisposition.decision})` : " · Returned to quarantine")}</p>
            {box.packing && <p>{box.packing.packagingCode} · Label {box.packing.labelRevision} · Packed {box.packing.packedAt.slice(0, 10)}{box.packing.bestBefore && ` · Best before ${box.packing.bestBefore}`} · {box.packing.storageInstructions}</p>}
            <p>{consignment ? `${consignment.destination} · ${consignment.state}` : "Awaiting consignment"}</p>
            <ul className={styles.list}>{traceState.lots.filter(lot => lineage.includes(lot.id)).map(lot => <li key={lot.id}>{lot.id} · {lot.date.slice(0, 10)} · {kg(lot.grams)}
              {lot.cycleId && ` · Cycle ${lot.cycleId} · Plot ${lot.plotId}`}
              {lot.plotRevision ? ` · Plot revision ${lot.plotRevision} · Field report ${lot.reportRevision ?? "unlinked"}` : ` · ${lot.grade}`}</li>)}</ul>
            <details>
              <summary>Processing and custody evidence</summary>
              <ul className={styles.list}>
                {traceState.lots.filter(lot => lineage.includes(lot.id) && lot.runId).map(lot =>
                  <li key={lot.id}><strong>{lot.id}</strong> · Run {lot.runId} · Quality {lot.quality?.decision ?? "pending"}{lot.quality && ` · ${lot.quality.reference}`}</li>)}
                {traceState.movements.filter(move => lineage.includes(move.lot)).map(move =>
                  <li key={move.id}>{move.lot} · {kg(move.grams)} · {move.from} to {move.to}</li>)}
              </ul>
            </details>
            {qr && <figure><a href={traceLink}><img src={qr} alt={`QR label for ${box.serial}`} width={160} height={160} /></a><figcaption><a href={traceLink}>{live ? "Open public trace" : "Open local trace link"}</a> · <a href={qr} download={`${box.serial}.png`}>Download label</a> <button type="button" onClick={() => printQr(qr, box.serial)}>Print QR</button></figcaption></figure>}
            {live && traceToken && <button type="button" onClick={() => {
              if (window.confirm("Revoke the printed trace link for this package?")) action({ type: "revoke-label", serial: box.serial });
            }}>Revoke trace label</button>}
            {live && !traceToken && !box.recalled && !box.returnedAt && consignment &&
              ["ready", "dispatched", "delivered"].includes(consignment.state) && <form onSubmit={event => submit(event, data =>
                ({ type: "replace-label", serial: box.serial, reason: field(data, "reason") }))}>
                <Input name="reason" label="Replacement reason" /><button>Issue replacement label</button>
              </form>}
            {!canPrint && <p>A label is available for an eligible package after release.</p>}
          </>}
        </Section>
        <Section title="Recall by source lot">
          <form onSubmit={event => submit(event, data => ({ type: "recall", lot: field(data, "lot") }))}>
            <Choice name="lot" label="Affected lot" choices={lots} /><button>Mark descendant packages recalled</button>
          </form>
          <p>Recalled packages {state.packages.filter(item => item.recalled).length}</p>
        </Section>
      </>}
    </div>}
  </main>;
}

function allocations(value: string) {
  return value.split(/\r?\n/).filter(line => line.trim()).map(line => line.split(",").map(part => part.trim()));
}
