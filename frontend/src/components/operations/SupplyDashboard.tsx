"use client";

import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { SupplyRecord } from "@/lib/operations/supply-view";

export default function SupplyDashboard({ records, preview }: { records: SupplyRecord[]; preview: boolean }) {
  const t = useTranslations("supplyViews");
  const format = useFormatter();
  const [search, setSearch] = useState("");
  const [fruit, setFruit] = useState("");
  const [grade, setGrade] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = records.find(record => record.id === selectedId);
  const fruits = useMemo(() => [...new Set(records.map(record => record.fruit).filter(Boolean))], [records]);
  const grades = useMemo(() => [...new Set(records.map(record => record.grade).filter((item): item is string => !!item))], [records]);
  const filtered = useMemo(() => records.filter(record => (!fruit || record.fruit === fruit) && (!grade || record.grade === grade) && `${record.id} ${record.fruit} ${record.variety} ${record.stage}`.toLowerCase().includes(search.trim().toLowerCase())), [records, search, fruit, grade]);
  const stock = filtered.reduce((sum, record) => sum + record.stockGrams, 0);
  const attention = filtered.filter(record => record.attention).length;
  const kg = (grams: number) => `${format.number(grams / 1000, { maximumFractionDigits: 3 })} kg`;
  return <section aria-labelledby="supply-dashboard-title" className="space-y-5 rounded-xl border border-border bg-surface p-5 text-foreground sm:p-7">
    <div><h2 id="supply-dashboard-title" className="font-display text-2xl font-bold text-primary">{t("dashboardTitle")}</h2>
      <p className="mt-2 text-sm text-foreground-muted">{t(preview ? "previewNotice" : "liveNotice")}</p></div>
    <dl className="grid gap-3 sm:grid-cols-3" aria-live="polite">
      {[["stock", kg(stock)], ["batches", format.number(filtered.length)], ["attention", format.number(attention)]].map(([key, value]) => <div key={key} className="rounded-xl bg-background-alt p-4"><dt className="text-sm text-foreground-muted">{t(key)}</dt><dd className="mt-1 text-xl font-semibold text-primary">{value}</dd></div>)}
    </dl>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="block text-sm font-semibold">{t("search")}<input type="search" value={search} onChange={event => setSearch(event.target.value)} className="mt-2 min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-foreground focus-ring-custom" /></label>
      {fruits.length > 1 && <label className="block text-sm font-semibold">{t("fruitFilter")}<select value={fruit} onChange={event => setFruit(event.target.value)} className="mt-2 min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-foreground focus-ring-custom"><option value="">{t("all")}</option>{fruits.map(item => <option key={item}>{item}</option>)}</select></label>}
      {grades.length > 0 && <label className="block text-sm font-semibold">{t("gradeFilter")}<select value={grade} onChange={event => setGrade(event.target.value)} className="mt-2 min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-foreground focus-ring-custom"><option value="">{t("all")}</option>{grades.map(item => <option key={item}>{item}</option>)}</select></label>}
    </div>
    {grades.length > 0 && <div aria-label={t("gradeDistribution")} className="rounded-xl bg-background-alt p-4"><h3 className="font-semibold">{t("gradeDistribution")}</h3><ul className="mt-2 grid gap-2 sm:grid-cols-3">{grades.map(item => <li key={item} className="text-sm"><span className="font-semibold">{item}</span> · {kg(filtered.filter(record => record.grade === item).reduce((sum, record) => sum + record.stockGrams, 0))}</li>)}</ul></div>}
    {attention > 0 && <div className="rounded-xl border border-border p-4"><h3 className="font-semibold">{t("attention")}</h3><ul className="mt-2 flex flex-wrap gap-2">{filtered.filter(record => record.attention).map(record => <li key={record.id}><button type="button" onClick={() => setSelectedId(record.id)} className="min-h-11 rounded-lg bg-background-alt px-3 text-sm font-semibold text-primary focus-ring-custom"><bdi>{record.id}</bdi></button></li>)}</ul></div>}
    {filtered.length ? <ul className="divide-y divide-border border-y border-border">{filtered.map(record => <li key={record.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
      <span><bdi className="font-semibold">{record.id}</bdi><span className="ms-2 text-foreground-muted">{record.fruit || record.variety || record.stage}</span></span>
      <button type="button" onClick={() => setSelectedId(record.id)} className="min-h-11 rounded-lg px-3 font-semibold text-primary underline underline-offset-4 focus-ring-custom">{t("details")}</button>
    </li>)}</ul> : <p className="rounded-xl bg-background-alt p-4 text-sm text-foreground-muted">{t("empty")}</p>}
    {selected && <div role="region" aria-label={t("details")} className="rounded-xl border border-border bg-background-alt p-4 text-sm">
      <div className="flex items-center justify-between gap-3"><h3 className="font-semibold"><bdi>{selected.id}</bdi></h3><button type="button" onClick={() => setSelectedId(null)} className="min-h-11 rounded-lg px-3 text-primary focus-ring-custom">{t("close")}</button></div>
      <dl className="mt-3 grid gap-2 sm:grid-cols-2"><div><dt className="text-foreground-muted">{t("stage")}</dt><dd>{selected.stage}</dd></div><div><dt className="text-foreground-muted">{t("location")}</dt><dd>{selected.location}</dd></div><div><dt className="text-foreground-muted">{t("stock")}</dt><dd>{kg(selected.stockGrams)}</dd></div>{selected.grade && <div><dt className="text-foreground-muted">{t("grade")}</dt><dd>{selected.grade}</dd></div>}</dl>
    </div>}
  </section>;
}
