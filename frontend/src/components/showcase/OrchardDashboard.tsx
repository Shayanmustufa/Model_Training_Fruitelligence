"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, Package, Trees, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Card, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { batches, fruitIds, grades, type Fruit, type Grade, type ShowcaseBatch } from "@/lib/showcaseData";

const control = "min-h-11 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const stages = ["harvest", "grading", "storage", "ready", "retail"] as const;

export default function OrchardDashboard({ active }: { active: boolean }) {
  const t = useTranslations("showcaseDashboard");
  const data = useTranslations("showcaseData");
  const format = useFormatter();
  const [fruit, setFruit] = useState<Fruit | "all">("all");
  const [grade, setGrade] = useState<Grade | "all">("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ShowcaseBatch | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const filtered = batches.filter((batch) => (fruit === "all" || batch.fruit === fruit) && (grade === "all" || batch.grade === grade) && batch.id.toLowerCase().includes(search.trim().toLowerCase()));
  const total = filtered.reduce((sum, batch) => sum + batch.stockKg, 0);
  const alerts = filtered.filter((batch) => batch.grade === "C");
  const quantity = (value: number) => data("quantity", { quantity: format.number(value) });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (active && selected && dialog && !dialog.open) dialog.showModal();
    if (!active && dialog?.open) dialog.close();
  }, [active, selected]);

  function openDetails(batch: ShowcaseBatch, opener: HTMLButtonElement) {
    openerRef.current = opener;
    setSelected(batch);
  }

  function finishClose() {
    setSelected(null);
    // Tab exits should leave focus on the newly selected tab.
    if (active) openerRef.current?.focus();
  }

  const detailButton = (batch: ShowcaseBatch) => (
    <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={t("viewBatch", { batchId: batch.id })} onClick={(event) => openDetails(batch, event.currentTarget)}>
      {t("viewDetails")}<ArrowRight aria-hidden="true" className="size-4 rtl:rotate-180" />
    </button>
  );

  return (
    <div className="space-y-7" data-testid="orchard-dashboard">
      <div>
        <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">{t("title")}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-foreground-muted">{t("intro")}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3" aria-live="polite" aria-atomic="true">
        {[
          { key: "stock", value: quantity(total), icon: Package },
          { key: "batches", value: format.number(filtered.length), icon: Trees },
          { key: "attention", value: format.number(alerts.length), icon: AlertTriangle },
        ].map(({ key, value, icon: Icon }) => (
          <Card key={key}>
            <Icon aria-hidden="true" className="mb-3 size-5 text-primary" />
            <p className="text-sm text-foreground-muted">{t(`summary.${key}`)}</p>
            <p className="mt-2 font-display text-3xl font-bold text-primary" data-testid={`summary-${key === "attention" ? "alerts" : key}`}>{value}</p>
          </Card>
        ))}
      </div>
      <Card>
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex flex-1 flex-col gap-2 text-sm font-semibold text-foreground">
            {t("fruitFilter")}
            <select className={control} value={fruit} onChange={(event) => setFruit(event.target.value as Fruit | "all")} data-testid="fruit-filter">
              <option value="all">{t("allFruits")}</option>
              {fruitIds.map((id) => <option key={id} value={id}>{data(`fruits.${id}`)}</option>)}
            </select>
          </label>
          <label className="flex flex-1 flex-col gap-2 text-sm font-semibold text-foreground">
            {t("gradeFilter")}
            <select className={control} value={grade} onChange={(event) => setGrade(event.target.value as Grade | "all")} data-testid="grade-filter">
              <option value="all">{t("allGrades")}</option>
              {grades.map((id) => <option key={id} value={id}>{data("grade", { grade: id })}</option>)}
            </select>
          </label>
          <label className="flex min-w-40 flex-1 flex-col gap-2 text-sm font-semibold text-foreground">{t("searchBatch")}<input type="search" className={control} value={search} onChange={(event) => setSearch(event.target.value)} data-testid="batch-search" /></label>
          <button type="button" className={`${control} font-semibold text-primary hover:bg-primary/10`} onClick={() => { setFruit("all"); setGrade("all"); setSearch(""); }}>{t("clearFilters")}</button>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-foreground-muted">{t("gradingDisclaimer")}</p>
      </Card>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card>
          <CardTitle>{t("distribution")}</CardTitle>
          <div className="mt-5 space-y-5">
            {grades.map((id) => {
              const stock = filtered.filter((batch) => batch.grade === id).reduce((sum, batch) => sum + batch.stockKg, 0);
              return <div key={id}>
                <div className="mb-2 flex items-center justify-between gap-3 text-sm"><span>{data("grade", { grade: id })}</span><span className="font-semibold">{quantity(stock)}</span></div>
                <div className="h-2.5 overflow-hidden rounded-full bg-background-alt" aria-hidden="true"><div className="h-full rounded-full bg-primary" style={{ width: `${total ? (stock / total) * 100 : 0}%` }} /></div>
              </div>;
            })}
          </div>
        </Card>
        <Card>
          <CardTitle>{t("alerts")}</CardTitle>
          <p className="mt-2 text-xs leading-relaxed text-foreground-muted">{t("alertsExplanation")}</p>
          <div className="mt-4 space-y-3" data-testid="quality-alerts">
            {alerts.length ? alerts.map((batch) => <button key={batch.id} type="button" onClick={(event) => openDetails(batch, event.currentTarget)} className="flex w-full items-start gap-3 rounded-xl border border-border bg-background-alt p-3 text-start hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent-deep" />
              <span className="text-sm"><span className="block font-semibold"><bdi>{batch.id}</bdi> · {data(`fruits.${batch.fruit}`)}</span><span className="text-foreground-muted">{t("reviewAlert", { quantity: quantity(batch.stockKg) })}</span></span>
            </button>) : <p className="text-sm text-foreground-muted">{t("noAlerts")}</p>}
          </div>
        </Card>
      </div>
      <Card>
        <CardTitle>{t("inventory")}</CardTitle>
        <p className="mb-5 mt-2 text-xs text-foreground-muted">{t("datesNote")}</p>
        {!filtered.length ? <p className="py-8 text-center text-sm text-foreground-muted">{t("empty")}</p> : <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-start text-sm" data-testid="inventory-table">
              <caption className="sr-only">{t("inventoryCaption")}</caption>
              <thead><tr className="border-b border-border text-foreground-muted">{["batch", "fruit", "grade", "stock", "stage", "details"].map((column) => <th scope="col" className="px-3 py-3 text-start font-semibold" key={column}>{t(`columns.${column}`)}</th>)}</tr></thead>
              <tbody>{filtered.map((batch) => <tr key={batch.id} className="border-b border-border/60 last:border-0" data-batch-id={batch.id}>
                <th scope="row" className="px-3 py-2 text-start font-semibold"><bdi>{batch.id}</bdi></th><td className="px-3 py-2">{data(`fruits.${batch.fruit}`)}</td><td className="px-3 py-2">{data("grade", { grade: batch.grade })}</td><td className="px-3 py-2 whitespace-nowrap">{quantity(batch.stockKg)}</td><td className="px-3 py-2">{data(`stages.${batch.stage}`)}</td><td className="px-3 py-2">{detailButton(batch)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="grid gap-3 md:hidden" data-testid="inventory-cards">{filtered.map((batch) => <article key={batch.id} className="rounded-xl border border-border p-4" data-batch-id={batch.id}>
            <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold"><bdi>{batch.id}</bdi> · {data(`fruits.${batch.fruit}`)}</h4><Badge variant="outline">{data("grade", { grade: batch.grade })}</Badge></div>
            <p className="mt-3 text-sm">{quantity(batch.stockKg)}</p><p className="mb-2 mt-1 text-xs text-foreground-muted">{data(`stages.${batch.stage}`)}</p>{detailButton(batch)}
          </article>)}</div>
        </>}
      </Card>
      <dialog ref={dialogRef} onClose={finishClose} onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex="0"]'));
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (first && ((!event.shiftKey && document.activeElement === last) || (event.shiftKey && document.activeElement === first))) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }} aria-labelledby="batch-detail-title" aria-describedby="batch-detail-note" className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-border bg-surface p-5 text-start text-foreground shadow-2xl backdrop:bg-black/50 sm:p-7" data-testid="batch-dialog" data-batch-id={selected?.id}>
        {selected && <>
          <div className="flex items-start justify-between gap-4"><h3 id="batch-detail-title" className="font-display text-xl font-bold">{t("batchDetails", { batchId: selected.id })}</h3><button autoFocus type="button" aria-label={t("closeDetails")} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => dialogRef.current?.close()}><X aria-hidden="true" className="size-5" /></button></div>
          <p id="batch-detail-note" className="mt-3 text-xs leading-relaxed text-foreground-muted">{t("gradingDisclaimer")}</p>
          <dl className="my-6 grid gap-4 sm:grid-cols-2">{[
            [t("columns.fruit"), data(`fruits.${selected.fruit}`)], [t("columns.grade"), data("grade", { grade: selected.grade })], [t("columns.stock"), quantity(selected.stockKg)], [t("orchard"), data(`orchards.${selected.orchardKey}`)], [t("harvestDate"), format.dateTime(new Date(`${selected.harvestDate}T12:00:00Z`), { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })],
          ].map(([label, value]) => <div key={label}><dt className="text-xs text-foreground-muted">{label}</dt><dd className="mt-1 text-sm font-semibold">{value}</dd></div>)}</dl>
          <h4 className="font-semibold">{t("handling")}</h4><p className="mb-6 mt-2 text-sm leading-relaxed text-foreground-muted">{data(`handling.${selected.handlingKey}`)}</p>
          <h4 className="font-semibold">{t("journey")}</h4><p className="mb-4 mt-2 text-xs text-foreground-muted">{t("journeyNote")}</p>
          <ol className="space-y-2">{stages.map((stage, index) => {
            const currentIndex = stages.indexOf(selected.stage);
            const status = index < currentIndex ? "completed" : index === currentIndex ? "current" : "pending";
            return <li key={stage} aria-current={status === "current" ? "step" : undefined} className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-sm ${status === "current" ? "border-primary bg-primary/10" : "border-border"}`}><span>{data(`stages.${stage}`)}</span><span className="text-xs text-foreground-muted">{t(`journeyStatus.${status}`)}</span></li>;
          })}</ol>
        </>}
      </dialog>
    </div>
  );
}
