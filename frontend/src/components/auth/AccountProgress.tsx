"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { FormStatus, secondaryClass } from "./form-ui";

type Answer = "yes" | "no" | "not_sure";
interface Progress {
  profile: { country: string | null; diabetes: Answer | null; hypertension: Answer | null; anemia: Answer | null; constipation: Answer | null; weightManagement: Answer | null; updatedAt: string } | null;
  totals: { total: number; accepted: number; unrecognized: number };
  lastScanAt: string | null; lastActivityAt: string | null;
  history: { id: string; createdAt: string; captureMode: string; fruitType: string | null; variety: string | null; confidence: number | null; outcome: string }[];
  page: number; pageSize: number; totalPages: number;
}

export default function AccountProgress() {
  const t = useTranslations("auth.progress");
  const countries = useTranslations("healthProfile.countries");
  const varieties = useTranslations("varieties");
  const locale = useLocale();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Progress | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/account/progress?page=${page}&pageSize=10`, { cache: "no-store", signal: controller.signal })
      .then(async response => { if (!response.ok) throw new Error(); return response.json() as Promise<Progress>; })
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(() => { if (!controller.signal.aborted) setError(t("loadError")); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [page, retry, t]);
  function load(nextPage = page) { setBusy(true); setError(""); setData(null); setPage(nextPage); setRetry(value => value + 1); }
  const date = (value: string | null) => value ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : t("none");
  const country = (value: string | null) => value ? (countries.has(value) ? countries(value) : value) : t("none");
  function scanName(scan: Progress["history"][number]) {
    if (scan.variety) {
      const canonical = ["Ajwa", "Amber", "Kalmi", "Mabroom", "Mazafati", "Rabbi", "Sagai", "Zahedi"].find(name => name.toLowerCase() === scan.variety!.trim().toLowerCase());
      const key = `${canonical || scan.variety}.name`;
      return varieties.has(key) ? varieties(key) : scan.variety;
    }
    if (scan.fruitType === "date" || scan.fruitType === "dates") return t("dateFruit");
    if (!scan.fruitType || scan.fruitType === "unknown") return t("unrecognized");
    return scan.fruitType;
  }
  return <section className="space-y-5" aria-busy={busy} aria-label={t("title")}>
    <FormStatus error={error} />
    {error && <button type="button" onClick={() => load()} className={secondaryClass}>{t("retry")}</button>}
    {busy && <p role="status" className="rounded-xl bg-white p-6 text-foreground-muted">{t("loading")}</p>}
    {data && <>
      <section className="rounded-xl bg-white p-6"><h2 className="text-lg font-semibold">{t("title")}</h2><p className="mt-2 text-sm leading-relaxed text-foreground-muted">{t("scope")}</p><dl className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-3">{(["total", "accepted", "unrecognized"] as const).map(key => <div key={key}><dt className="text-sm text-foreground-muted">{t(key)}</dt><dd className="mt-1 text-3xl font-semibold text-primary">{new Intl.NumberFormat(locale).format(data.totals[key])}</dd></div>)}</dl><dl className="mt-6 grid gap-4 sm:grid-cols-2"><div><dt className="text-sm text-foreground-muted">{t("lastScan")}</dt><dd className="mt-1">{date(data.lastScanAt)}</dd></div><div><dt className="text-sm text-foreground-muted">{t("lastActivity")}</dt><dd className="mt-1">{date(data.lastActivityAt)}</dd></div></dl></section>
      <section className="rounded-xl bg-white p-6"><h2 className="text-lg font-semibold">{t("profile")}</h2>{data.profile ? <><dl className="mt-5 grid gap-4 sm:grid-cols-2"><div><dt className="text-sm text-foreground-muted">{t("country")}</dt><dd className="mt-1">{country(data.profile.country)}</dd></div>{(["diabetes", "hypertension", "anemia", "constipation", "weightManagement"] as const).map(key => <div key={key}><dt className="text-sm text-foreground-muted">{t(key)}</dt><dd className="mt-1">{t(data.profile![key] || "none")}</dd></div>)}</dl><p className="mt-5 text-sm text-foreground-muted">{t("updated", { date: date(data.profile.updatedAt) })}</p></> : <p className="mt-3 text-foreground-muted">{t("emptyProfile")}</p>}</section>
      <section className="rounded-xl bg-white p-6"><h2 className="text-lg font-semibold">{t("history")}</h2>{data.history.length === 0 ? <p className="mt-3 text-foreground-muted">{t("emptyHistory")}</p> : <ul className="mt-4 divide-y divide-primary/10">{data.history.map(scan => <li key={scan.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-medium">{scanName(scan)}</p><p className="mt-1 text-sm text-foreground-muted"><time dateTime={scan.createdAt}>{date(scan.createdAt)}</time></p></div><div className="text-sm"><p>{t(scan.outcome === "accepted" ? "accepted" : "unrecognized")}</p><p className="mt-1 text-foreground-muted">{scan.confidence === null ? t("none") : new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(scan.confidence / 100)}</p></div></li>)}</ul>}{data.totalPages > 1 && <nav aria-label={t("pagination")} className="mt-5 flex flex-wrap items-center justify-between gap-3"><button disabled={page <= 1 || busy} onClick={() => load(page - 1)} className={secondaryClass}>{t("previous")}</button><span className="text-sm">{t("page", { page: data.page, total: data.totalPages })}</span><button disabled={page >= data.totalPages || busy} onClick={() => load(page + 1)} className={secondaryClass}>{t("next")}</button></nav>}</section>
    </>}
  </section>;
}
