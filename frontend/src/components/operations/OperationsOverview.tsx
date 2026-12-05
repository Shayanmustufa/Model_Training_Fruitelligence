import { balance, latestFieldReport, operatorCropStage, storageLocations, transferOutstanding, type Workflow } from "@/lib/operations/workflow";
import { canOperate, type OperationAction, type OperationRole } from "@/lib/operations/permissions";
import styles from "./operations.module.css";

const kg = (grams: number) => `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 }).format(grams / 1000)} kg`;
type Area = "Farms" | "Stock" | "Processing" | "Shipments";

export default function OperationsOverview({ state, roles, open, showStockSummary = true }: {
  state: Workflow; roles: readonly OperationRole[]; open: (area: Area, record: string, target: string) => void; showStockSummary?: boolean;
}) {
  const can = (action: OperationAction) => canOperate({
    userId: "operator", assignments: roles.map(role => ({ siteId: "current", role })),
  }, action, ["current"]);
  const storage = storageLocations(state);
  const available = state.lots.reduce((sum, lot) => sum + storage.reduce((total, location) => total + balance(state, lot.id, location), 0), 0);
  const transit = state.lots.reduce((sum, lot) => sum + balance(state, lot.id, "transit"), 0);
  const cycles = [{ id: "", label: "Original cycle", stage: state.stage }, ...(state.cycles ?? []).map(cycle =>
    ({ id: cycle.id, label: `${cycle.varietyName} · ${cycle.season}`, stage: cycle.stage }))];
  const transfers = (state.transfers ?? []).filter(item => transferOutstanding(item) > 0);
  const shipments = state.shipments.filter(item => item.state === "draft" || item.state === "ready" || item.state === "dispatched");
  const processing = (state.runs ?? []).filter(run => !run.doneAt);

  type Item = { area: Area; record: string; target: string; text: string };
  const attention: Item[] = [
    ...cycles.flatMap(({ id, label }) => {
      const report = latestFieldReport(state, id || undefined);
      if (report?.status === "submitted" && can("review")) return [{ area: "Farms" as const, record: id, target: "cultivation-report", text: `Review report · ${label}` }];
      if (report?.status === "draft" && can("submit")) return [{ area: "Farms" as const, record: id, target: "cultivation-report", text: `Submit report · ${label}` }];
      return [];
    }),
    ...transfers.filter(() => can("receipt")).map(item => ({ area: "Stock" as const, record: item.reference, target: "receive", text: `Receive ${kg(transferOutstanding(item))} · ${item.reference}` })),
    ...(state.stockCounts ?? []).filter(item => item.status === "pending" && can("review-count")).map(item =>
      ({ area: "Stock" as const, record: item.reference, target: `count-${item.reference}`, text: `Review count · ${item.lot}` })),
    ...state.lots.filter(item => item.parents.length && !item.returnInput && item.quality?.decision !== "pass" && can("review-quality")).map(item =>
      ({ area: "Processing" as const, record: item.id, target: "quality", text: `${item.quality?.decision === "hold" ? "Quality hold" : "Review quality"} · ${item.id}` })),
    ...shipments.filter(item => item.state === "draft" && item.clearance !== "pass" && can("assess")).map(item =>
      ({ area: "Shipments" as const, record: item.id, target: `shipment-${item.id}`, text: `${item.reason ?? "Review clearance"} · ${item.id}` })),
  ];
  const work: Item[] = [
    ...cycles.filter(item => operatorCropStage(item.stage) === "active" && can("harvest")).map(item =>
      ({ area: "Farms" as const, record: item.id, target: "crop-lifecycle", text: `Active cycle · ${item.label} · Record harvest` })),
    ...processing.filter(() => can("process")).map(item =>
      ({ area: "Processing" as const, record: item.id, target: `run-${item.id}`, text: `Processing · ${item.id} · ${item.steps[item.records.length]?.name ?? "Finalize"}` })),
    ...shipments.filter(item => (item.state === "ready" && can("dispatch")) || (item.state === "dispatched" && can("deliver")) || (item.state === "draft" && item.clearance === "pass" && can("release"))).map(item =>
      ({ area: "Shipments" as const, record: item.id, target: `shipment-${item.id}`, text: `${item.id} · ${item.state === "dispatched" ? "Confirm delivery" : item.state === "ready" ? "Post dispatch" : "Release shipment"}` })),
  ];
  function list(items: Item[], empty: string) {
    return items.length ? <ul className={styles.list}>{items.map(item =>
      <li key={item.text}><button type="button" onClick={() => open(item.area, item.record, item.target)}>{item.text}</button></li>)}</ul> : <p>{empty}</p>;
  }
  return <>
    <section className={styles.card}><h2>Needs attention</h2>{list(attention, "No actions are waiting for your role.")}</section>
    {showStockSummary && <section className={styles.card}><h2>Stock summary</h2><dl>
      <dt>Available warehouse stock</dt><dd>{kg(available)}</dd><dt>In transit</dt><dd>{kg(transit)}</dd>
    </dl></section>}
    <section className={styles.card}><h2>Open work</h2>{list(work, "No open work for your role.")}</section>
  </>;
}
