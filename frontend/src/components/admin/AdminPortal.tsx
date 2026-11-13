"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Activity, ArrowDownToLine, ArrowRight, ClipboardList, HeartPulse, Images, LayoutDashboard, LoaderCircle, LogOut, Mail, Search, Settings2, ShieldCheck, Trash2, Users, X } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import AdminSettingsPanel from "@/components/auth/AdminSettingsPanel";
import LanguageSwitcher from "@/components/layout/LanguageSwitcher";
import ModelWorkbench from "@/components/admin/ModelWorkbench";

type Tab = "overview" | "visitors" | "health-profiles" | "subscribers" | "scans" | "audit" | "settings" | "model-workbench";
type Dataset = Exclude<Tab, "overview" | "settings" | "model-workbench">;
type ApiRecord = Record<string, unknown>;
type ListResponse = { items: ApiRecord[]; total: number; page: number; pageSize: number };
type Filters = { search: string; from: string; to: string; country: string; locale: string; condition: string; answer: string; outcome: string; status: string; fruit: string; variety: string; visitorId: string; sort: string; order: "asc" | "desc" };
type DeleteTarget = { id: string; dataset: "visitors" | "subscribers"; label: string };

const tabs = ["overview", "visitors", "health-profiles", "subscribers", "scans", "audit", "model-workbench", "settings"] as const;
const icons = { overview: LayoutDashboard, visitors: Users, "health-profiles": HeartPulse, subscribers: Mail, scans: Activity, audit: ShieldCheck, settings: Settings2, "model-workbench": Images };
const defaultFilters: Filters = { search: "", from: "", to: "", country: "", locale: "", condition: "", answer: "", outcome: "", status: "", fruit: "", variety: "", visitorId: "", sort: "", order: "desc" };
const control = "min-h-11 w-full rounded-xl border border-border-light bg-white px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";
const secondary = "focus-ring-custom inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border-light bg-white px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/5 disabled:opacity-50";
const primary = "focus-ring-custom inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50";
const card = "rounded-2xl border border-border-light bg-white p-5 shadow-sm sm:p-6";

const columns: Record<Dataset, string[]> = {
  visitors: ["id", "email", "country", "locale", "scanCount", "hasConsent", "lastSeenAt"],
  "health-profiles": ["visitorId", "country", "diabetes", "hypertension", "anemia", "constipation", "weightManagement", "updatedAt"],
  subscribers: ["email", "status", "source", "subscribedAt"],
  scans: ["createdAt", "fruitType", "variety", "outcome", "confidence", "captureMode", "visitorId"],
  audit: ["createdAt", "action", "actorUserId", "targetType", "outcome"],
};

function value(record: ApiRecord, key: string): unknown { return record[key] ?? (key === "weightManagement" ? record.weight_management : undefined); }
function idOf(record: ApiRecord, tab: Dataset): string { return String(value(record, tab === "health-profiles" ? "visitorId" : "id") ?? ""); }
function query(filters: Filters, page: number) {
  const params = new URLSearchParams({ page: String(page), pageSize: "20", order: filters.order });
  for (const key of ["search", "from", "to", "country", "locale", "condition", "answer", "outcome", "status", "fruit", "variety", "visitorId", "sort"] as const) if (filters[key]) params.set(key, filters[key]);
  return params.toString();
}

export default function AdminPortal({ ownerId }: { ownerId: string }) {
  const t = useTranslations("adminPortal");
  const authT = useTranslations("auth");
  const formatter = useFormatter();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("overview");
  const [workbenchOpened, setWorkbenchOpened] = useState(false);
  const [workbenchPending, setWorkbenchPending] = useState(false);
  const [draft, setDraft] = useState<Filters>(defaultFilters);
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [page, setPage] = useState(1);
  const [overview, setOverview] = useState<ApiRecord | null>(null);
  const [list, setList] = useState<ListResponse | null>(null);
  const [detail, setDetail] = useState<ApiRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const detailDialog = useRef<HTMLDialogElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (signal?.aborted) return;
    if (tab === "settings" || tab === "model-workbench") return;
    setLoading(true); setError("");
    try {
      const endpoint = tab === "overview" ? `/api/admin/overview?${query(filters, 1)}` : `/api/admin/${tab}?${query(filters, page)}`;
      const response = await fetch(endpoint, { cache: "no-store", signal });
      if (response.status === 401) { router.replace("/admin/login"); return; }
      if (!response.ok) throw new Error("admin-api");
      const data = await response.json();
      if (signal?.aborted) return;
      if (tab === "overview") setOverview(data as ApiRecord);
      else setList(data as ListResponse);
    } catch (cause) { if (!(cause instanceof DOMException && cause.name === "AbortError")) setError(t("errors.load")); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [tab, filters, page, router, t]);

  useEffect(() => { const controller = new AbortController(); void Promise.resolve().then(() => load(controller.signal)); return () => controller.abort(); }, [load]);
  useEffect(() => { const dialog = detailDialog.current; if (detail && dialog && !dialog.open) dialog.showModal(); }, [detail]);
  useEffect(() => { const dialog = deleteDialog.current; if (deleteTarget && dialog && !dialog.open) dialog.showModal(); }, [deleteTarget]);

  function switchTab(next: Tab) { if (next === "model-workbench") setWorkbenchOpened(true); setTab(next); setPage(1); setList(null); setError(""); setSuccess(""); }
  function applyFilters(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); setFilters(draft); setPage(1); }
  function resetFilters() { setDraft(defaultFilters); setFilters(defaultFilters); setPage(1); }
  function trapDialogFocus(event: React.KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex="0"]'));
    const first = controls[0]; const last = controls[controls.length - 1];
    if (first && last && ((!event.shiftKey && document.activeElement === last) || (event.shiftKey && document.activeElement === first))) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
  }
  function display(raw: unknown, key?: string) {
    if (raw === null || raw === undefined || raw === "") return t("emptyValue");
    if (typeof raw === "boolean") return t(raw ? "yes" : "no");
    if (typeof raw === "number") return key === "confidence" ? `${formatter.number(raw, { maximumFractionDigits: 1 })}%` : formatter.number(raw);
    if (typeof raw === "string" && (key?.endsWith("At") || key === "startedAt" || key === "lastSeenAt")) {
      const date = new Date(raw); if (!Number.isNaN(date.valueOf())) return formatter.dateTime(date, { dateStyle: "medium", timeStyle: "short" });
    }
    if (typeof raw === "string" && ["yes", "no", "not_sure", "accepted", "unrecognized", "subscribed", "unsubscribed", "upload", "camera", "success", "denied", "error"].includes(raw)) return t(`values.${raw}`);
    return String(raw);
  }

  async function openVisitor(record: ApiRecord, button: HTMLButtonElement) {
    const id = String(value(record, "id") ?? value(record, "visitorId") ?? "");
    if (!id) return;
    opener.current = button; setBusy(true); setError("");
    try {
      const response = await fetch(`/api/admin/visitors/${encodeURIComponent(id)}`, { cache: "no-store" });
      if (response.status === 401) { router.replace("/admin/login"); return; }
      if (!response.ok) throw new Error("detail");
      setDetail(await response.json());
    } catch { setError(t("errors.detail")); }
    finally { setBusy(false); }
  }

  async function exportCsv() {
    if (tab === "overview" || tab === "settings") return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/admin/exports?dataset=${tab}&${query(filters, page)}`, { cache: "no-store" });
      if (response.status === 401) { router.replace("/admin/login"); return; }
      if (!response.ok) throw new Error("export");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${tab}.csv`; document.body.append(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
      setSuccess(t("exported"));
    } catch { setError(t("errors.export")); }
    finally { setBusy(false); }
  }

  function askDelete(target: DeleteTarget, button: HTMLButtonElement) { opener.current = button; setDeleteTarget(target); }
  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/admin/${deleteTarget.dataset}/${encodeURIComponent(deleteTarget.id)}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: true }) });
      if (response.status === 401) { router.replace("/admin/login"); return; }
      if (!response.ok) throw new Error("delete");
      deleteDialog.current?.close(); setDeleteTarget(null); setDetail(null); detailDialog.current?.close();
      setSuccess(t("deleted")); await load();
    } catch { setError(t("errors.delete")); }
    finally { setBusy(false); }
  }

  async function signOut() {
    if (workbenchPending && !window.confirm(t("workbenchLeaveConfirm"))) return;
    setBusy(true); setError("");
    try { const result = await authClient.signOut(); if (result.error) throw result.error; router.replace("/admin/login"); router.refresh(); }
    catch { setError(t("errors.signOut")); setBusy(false); }
  }
  function viewAllScans() {
    const visitorId = String(detailVisitor?.id ?? "");
    if (!visitorId) return;
    const next = { ...defaultFilters, visitorId };
    setFilters(next); setDraft(next); setPage(1); setTab("scans");
    detailDialog.current?.close();
  }

  const activeList = list?.items ?? [];
  const totalPages = list ? Math.max(1, Math.ceil(list.total / list.pageSize)) : 1;
  const detailVisitor = (detail?.visitor && typeof detail.visitor === "object" ? detail.visitor : detail) as ApiRecord | null;

  return <div className="min-h-screen bg-background-light text-foreground" data-ui data-testid="admin-portal">
    <header className="border-b border-border-light bg-white/90">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
        <div><p className="font-display text-xl font-bold text-primary">{authT("brand")}</p><p className="text-xs font-semibold uppercase tracking-[0.15em] text-foreground-muted">{t("eyebrow")}</p></div>
        <div className="flex items-center gap-2"><LanguageSwitcher /><button type="button" className={secondary} disabled={busy} onClick={() => void signOut()}><LogOut aria-hidden="true" className="size-4" />{authT("signOut")}</button></div>
      </div>
    </header>
    <div className="mx-auto grid max-w-7xl gap-6 px-4 pb-14 pt-6 sm:px-6 lg:grid-cols-[210px_minmax(0,1fr)] lg:px-8">
      <nav aria-label={t("navigation")} className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible">
        {tabs.map((item) => { const Icon = icons[item]; return <button key={item} type="button" aria-current={tab === item ? "page" : undefined} onClick={() => switchTab(item)} className={`focus-ring-custom inline-flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-4 py-2 text-start text-sm font-semibold transition-colors ${tab === item ? "bg-primary text-white" : "text-primary hover:bg-primary/8"}`}><Icon aria-hidden="true" className="size-4" />{t(`tabs.${item}`)}</button>; })}
      </nav>
      <main id="main-content" className="min-w-0 space-y-6">
        {tab !== "model-workbench" && <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent-deep">{t("recordedLabel")}</p><h1 className="mt-1 font-display text-3xl font-bold text-primary">{t(`tabs.${tab}`)}</h1><p className="mt-2 text-sm leading-relaxed text-foreground-muted">{t(`descriptions.${tab}`)}</p></div>{tab !== "overview" && tab !== "settings" && <button type="button" disabled={busy} className={secondary} onClick={() => void exportCsv()}><ArrowDownToLine aria-hidden="true" className="size-4" />{t("exportCsv")}</button>}</div>}
        {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}{success && <p role="status" className="rounded-xl bg-primary/8 p-4 text-sm text-primary">{success}</p>}
        {tab === "overview" && <><form onSubmit={applyFilters} className={`${card} grid gap-3 sm:grid-cols-2 xl:grid-cols-4`} aria-label={t("filters.title")}><Field label={t("filters.search")}><input type="search" value={draft.search} onChange={(e) => setDraft({ ...draft, search: e.target.value })} className={control} /></Field><Field label={t("filters.from")}><input type="date" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} className={control} /></Field><Field label={t("filters.to")}><input type="date" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} className={control} /></Field><Field label={t("filters.country")}><input value={draft.country} onChange={(e) => setDraft({ ...draft, country: e.target.value })} className={control} /></Field><Field label={t("filters.locale")}><select value={draft.locale} onChange={(e) => setDraft({ ...draft, locale: e.target.value })} className={control}><option value="">{t("filters.all")}</option><option value="en">{t("locales.en")}</option><option value="ur">{t("locales.ur")}</option><option value="ar">{t("locales.ar")}</option></select></Field><Field label={t("filters.outcome")}><select value={draft.outcome} onChange={(e) => setDraft({ ...draft, outcome: e.target.value })} className={control}><option value="">{t("filters.all")}</option><option value="accepted">{t("values.accepted")}</option><option value="unrecognized">{t("values.unrecognized")}</option></select></Field><Field label={t("filters.fruit")}><input value={draft.fruit} onChange={(e) => setDraft({ ...draft, fruit: e.target.value })} className={control} /></Field><Field label={t("filters.variety")}><input value={draft.variety} onChange={(e) => setDraft({ ...draft, variety: e.target.value })} className={control} /></Field><div className="flex items-end gap-2 sm:col-span-2 xl:col-span-4"><button type="submit" className={primary}><Search aria-hidden="true" className="size-4" />{t("filters.apply")}</button><button type="button" className={secondary} onClick={resetFilters}>{t("filters.clear")}</button></div><p className="text-xs text-foreground-muted sm:col-span-2 xl:col-span-4">{t("filters.relevantDatasets")}</p></form><Overview data={overview} loading={loading} t={t} display={display} /></>}
        {tab === "settings" && <AdminSettingsPanel />}
        {workbenchOpened && <div hidden={tab !== "model-workbench"}><ModelWorkbench key={ownerId} ownerId={ownerId} active={tab === "model-workbench"} onPendingChange={setWorkbenchPending} /></div>}
        {tab !== "overview" && tab !== "settings" && tab !== "model-workbench" && <>
          <form onSubmit={applyFilters} className={`${card} grid gap-3 sm:grid-cols-2 xl:grid-cols-4`} aria-label={t("filters.title")}>
            <Field label={t("filters.search")}><input type="search" value={draft.search} onChange={(e) => setDraft({ ...draft, search: e.target.value })} className={control} /></Field>
            <Field label={t("filters.from")}><input type="date" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} className={control} /></Field>
            <Field label={t("filters.to")}><input type="date" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} className={control} /></Field>
            {(tab === "visitors" || tab === "health-profiles" || tab === "scans") && <><Field label={t("filters.country")}> <input value={draft.country} onChange={(e) => setDraft({ ...draft, country: e.target.value })} className={control} /></Field><Field label={t("filters.locale")}><select value={draft.locale} onChange={(e) => setDraft({ ...draft, locale: e.target.value })} className={control}><option value="">{t("filters.all")}</option><option value="en">{t("locales.en")}</option><option value="ur">{t("locales.ur")}</option><option value="ar">{t("locales.ar")}</option></select></Field><Field label={t("filters.condition")}><select value={draft.condition} onChange={(e) => setDraft({ ...draft, condition: e.target.value })} className={control}><option value="">{t("filters.all")}</option>{["diabetes", "hypertension", "anemia", "constipation", "weight_management"].map((name) => <option key={name} value={name}>{t(`columns.${name === "weight_management" ? "weightManagement" : name}`)}</option>)}</select></Field><Field label={t("filters.answer")}><select value={draft.answer} onChange={(e) => setDraft({ ...draft, answer: e.target.value })} className={control}><option value="">{t("filters.all")}</option>{["yes", "no", "not_sure"].map((answer) => <option key={answer} value={answer}>{t(`values.${answer}`)}</option>)}</select></Field></>}
            {tab === "subscribers" && <Field label={t("filters.status")}><select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })} className={control}><option value="">{t("filters.all")}</option><option value="subscribed">{t("values.subscribed")}</option><option value="unsubscribed">{t("values.unsubscribed")}</option></select></Field>}
            {tab === "scans" && <><Field label={t("filters.outcome")}><select value={draft.outcome} onChange={(e) => setDraft({ ...draft, outcome: e.target.value })} className={control}><option value="">{t("filters.all")}</option><option value="accepted">{t("values.accepted")}</option><option value="unrecognized">{t("values.unrecognized")}</option></select></Field><Field label={t("filters.fruit")}><input value={draft.fruit} onChange={(e) => setDraft({ ...draft, fruit: e.target.value })} className={control} /></Field><Field label={t("filters.variety")}><input value={draft.variety} onChange={(e) => setDraft({ ...draft, variety: e.target.value })} className={control} /></Field>{draft.visitorId && <p className="self-end rounded-xl bg-primary/8 px-3 py-2 text-sm text-primary">{t("filters.visitorSelected")}</p>}</>}
            <Field label={t("filters.sort")}><select value={draft.sort} onChange={(e) => setDraft({ ...draft, sort: e.target.value })} className={control}><option value="">{t("filters.defaultSort")}</option>{columns[tab].filter((key) => key.endsWith("At") || key === "email" || key === "country" || key === "fruitType").map((key) => <option key={key} value={key}>{t(`columns.${key}`)}</option>)}</select></Field>
            <Field label={t("filters.order")}><select value={draft.order} onChange={(e) => setDraft({ ...draft, order: e.target.value as Filters["order"] })} className={control}><option value="desc">{t("filters.newest")}</option><option value="asc">{t("filters.oldest")}</option></select></Field>
            <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-4"><button type="submit" className={primary}><Search aria-hidden="true" className="size-4" />{t("filters.apply")}</button><button type="button" className={secondary} onClick={resetFilters}>{t("filters.clear")}</button></div>
          </form>
          <section className={card} aria-busy={loading}>
            <div className="mb-4 flex items-center justify-between gap-3"><h2 className="font-display text-xl font-bold text-primary">{t(`tabs.${tab}`)}</h2><p className="text-sm text-foreground-muted">{formatter.number(list?.total ?? 0)} {t("results")}</p></div>
            {loading ? <p className="flex items-center gap-2 py-8 text-sm text-foreground-muted"><LoaderCircle aria-hidden="true" className="size-4 animate-spin" />{t("loading")}</p> : activeList.length === 0 ? <p className="py-8 text-center text-sm text-foreground-muted">{t("noRecords")}</p> : <>
              <div className="hidden overflow-x-auto lg:block"><table className="w-full text-sm"><caption className="sr-only">{t(`tabs.${tab}`)}</caption><thead><tr className="border-b border-border-light text-foreground-muted">{columns[tab].map((key) => <th key={key} scope="col" className="px-3 py-3 text-start font-semibold">{t(`columns.${key}`)}</th>)}{(tab === "visitors" || tab === "health-profiles" || tab === "subscribers") && <th scope="col" className="px-3 py-3 text-start font-semibold">{t("columns.actions")}</th>}</tr></thead><tbody>{activeList.map((record, index) => <tr key={idOf(record, tab) || index} className="border-b border-border-light/60 last:border-0">{columns[tab].map((key) => <td key={key} className="max-w-52 truncate px-3 py-3" title={String(value(record, key) ?? "")}><bdi>{display(value(record, key), key)}</bdi></td>)}{(tab === "visitors" || tab === "health-profiles" || tab === "subscribers") && <td className="px-3 py-2"><RowActions tab={tab} record={record} busy={busy} t={t} openVisitor={openVisitor} askDelete={askDelete} /></td>}</tr>)}</tbody></table></div>
              <div className="grid gap-3 lg:hidden">{activeList.map((record, index) => <article key={idOf(record, tab) || index} className="rounded-xl border border-border-light p-4"><dl className="grid gap-2 sm:grid-cols-2">{columns[tab].map((key) => <div key={key} className="min-w-0"><dt className="text-xs text-foreground-muted">{t(`columns.${key}`)}</dt><dd className="break-words text-sm font-semibold"><bdi>{display(value(record, key), key)}</bdi></dd></div>)}</dl>{(tab === "visitors" || tab === "health-profiles" || tab === "subscribers") && <div className="mt-3 border-t border-border-light pt-3"><RowActions tab={tab} record={record} busy={busy} t={t} openVisitor={openVisitor} askDelete={askDelete} /></div>}</article>)}</div>
            </>}
            {list && totalPages > 1 && <div className="mt-5 flex items-center justify-between gap-3 border-t border-border-light pt-4"><button className={secondary} type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>{t("pagination.previous")}</button><p className="text-sm text-foreground-muted">{t("pagination.status", { page: formatter.number(page), pages: formatter.number(totalPages) })}</p><button className={secondary} type="button" disabled={page >= totalPages || loading} onClick={() => setPage((p) => p + 1)}>{t("pagination.next")}</button></div>}
          </section>
        </>}
      </main>
    </div>
    <dialog ref={detailDialog} onClose={() => { setDetail(null); opener.current?.focus(); }} onKeyDown={trapDialogFocus} aria-labelledby="visitor-detail-title" className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-2xl border border-border-light bg-white p-5 text-foreground shadow-2xl backdrop:bg-black/50 sm:p-7">
      {detail && detailVisitor && <><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent-deep">{t("recordedLabel")}</p><h2 id="visitor-detail-title" className="mt-1 font-display text-2xl font-bold text-primary">{t("detail.title")}</h2></div><button autoFocus type="button" aria-label={t("close")} className={secondary} onClick={() => detailDialog.current?.close()}><X aria-hidden="true" className="size-4" /></button></div><DetailSection title={t("detail.identity")} data={detailVisitor} keys={["id", "email", "country", "locale", "firstSeenAt", "lastSeenAt"]} t={t} display={display} /><DetailSection title={t("detail.questionnaire")} data={detailVisitor} keys={["diabetes", "hypertension", "anemia", "constipation", "weightManagement", "questionnaireVersion", "profileUpdatedAt"]} t={t} display={display} />{(["consents", "visits", "scans"] as const).map((section) => <section key={section} className="mt-6"><h3 className="font-display text-lg font-bold text-primary">{t(`detail.${section}`)}</h3><div className="mt-3 space-y-2">{Array.isArray(detail[section]) && (detail[section] as ApiRecord[]).length ? (detail[section] as ApiRecord[]).map((item, index) => <dl key={String(item.id ?? index)} className="grid gap-2 rounded-xl border border-border-light p-3 text-sm sm:grid-cols-2">{Object.entries(item).filter(([key]) => !["guestTokenHash", "userId", "visitorId", "visitorSessionId"].includes(key)).map(([key, itemValue]) => <div key={key}><dt className="text-xs text-foreground-muted">{t.has(`columns.${key}`) ? t(`columns.${key}`) : key}</dt><dd className="break-words font-semibold"><bdi>{display(itemValue, key)}</bdi></dd></div>)}</dl>) : <p className="text-sm text-foreground-muted">{t("noRecords")}</p>}</div></section>)}{Number(detail.scanTotal ?? 0) > 0 && <button type="button" className={`${secondary} mt-5`} onClick={viewAllScans}>{t("detail.viewAllScans")} · {t("detail.scanTotal", { count: formatter.number(Number(detail.scanTotal)) })}</button>}<div className="mt-7 flex flex-wrap justify-end gap-2"><button type="button" className={secondary} onClick={() => detailDialog.current?.close()}>{t("close")}</button><button type="button" className="focus-ring-custom inline-flex min-h-11 items-center gap-2 rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800" onClick={(event) => askDelete({ dataset: "visitors", id: String(detailVisitor.id), label: String(detailVisitor.email ?? detailVisitor.id) }, event.currentTarget)}><Trash2 aria-hidden="true" className="size-4" />{t("delete")}</button></div></>}
    </dialog>
    <dialog ref={deleteDialog} onClose={() => { setDeleteTarget(null); opener.current?.focus(); }} onKeyDown={trapDialogFocus} aria-labelledby="delete-title" aria-describedby="delete-description" className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border-light bg-white p-6 text-foreground shadow-2xl backdrop:bg-black/50">
      {deleteTarget && <><h2 id="delete-title" className="font-display text-xl font-bold text-red-800">{t("deleteConfirm.title")}</h2><p id="delete-description" className="mt-3 text-sm leading-relaxed text-foreground-muted">{t("deleteConfirm.description", { target: deleteTarget.label })}</p><div className="mt-6 flex flex-wrap justify-end gap-2"><button type="button" className={secondary} onClick={() => deleteDialog.current?.close()}>{authT("cancel")}</button><button type="button" className="focus-ring-custom inline-flex min-h-11 items-center gap-2 rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50" disabled={busy} onClick={() => void confirmDelete()}>{t("deleteConfirm.action")}</button></div></>}
    </dialog>
  </div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="flex min-w-0 flex-col gap-2 text-xs font-semibold text-foreground-muted">{label}{children}</label>; }

function RowActions({ tab, record, busy, t, openVisitor, askDelete }: { tab: Dataset; record: ApiRecord; busy: boolean; t: ReturnType<typeof useTranslations<"adminPortal">>; openVisitor: (record: ApiRecord, button: HTMLButtonElement) => Promise<void>; askDelete: (target: DeleteTarget, button: HTMLButtonElement) => void }) {
  const id = idOf(record, tab);
  return <div className="flex flex-wrap gap-1">{(tab === "visitors" || tab === "health-profiles") && <button type="button" disabled={busy} className="focus-ring-custom inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-primary hover:bg-primary/8" onClick={(event) => void openVisitor(record, event.currentTarget)}>{t("details")}<ArrowRight aria-hidden="true" className="size-4 rtl:rotate-180" /></button>}{(tab === "visitors" || tab === "subscribers") && <button type="button" disabled={busy} className="focus-ring-custom inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-red-700 hover:bg-red-50" onClick={(event) => askDelete({ dataset: tab, id, label: String(value(record, "email") ?? id) }, event.currentTarget)}><Trash2 aria-hidden="true" className="size-4" />{t("delete")}</button>}</div>;
}

function DetailSection({ title, data, keys, t, display }: { title: string; data: ApiRecord; keys: string[]; t: ReturnType<typeof useTranslations<"adminPortal">>; display: (value: unknown, key?: string) => string }) {
  return <section className="mt-6"><h3 className="font-display text-lg font-bold text-primary">{title}</h3><dl className="mt-3 grid gap-3 rounded-xl border border-border-light p-4 sm:grid-cols-2">{keys.map((key) => <div key={key} className="min-w-0"><dt className="text-xs text-foreground-muted">{t(`columns.${key}`)}</dt><dd className="break-words text-sm font-semibold"><bdi>{display(value(data, key), key)}</bdi></dd></div>)}</dl></section>;
}

function Overview({ data, loading, t, display }: { data: ApiRecord | null; loading: boolean; t: ReturnType<typeof useTranslations<"adminPortal">>; display: (value: unknown, key?: string) => string }) {
  const count = (key: string) => Number(data?.[key] ?? 0);
  const distributions = ["fruitDistribution", "varietyDistribution"] as const;
  return <div className="space-y-5" aria-busy={loading}>{loading ? <p className="flex items-center gap-2 text-sm text-foreground-muted"><LoaderCircle aria-hidden="true" className="size-4 animate-spin" />{t("loading")}</p> : <><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{([ ["trackedVisitors", Users], ["healthProfiles", ClipboardList], ["completedScans", Activity], ["subscribers", Mail] ] as const).map(([key, Icon]) => <section key={key} className={card}><Icon aria-hidden="true" className="size-5 text-primary" /><p className="mt-4 text-sm text-foreground-muted">{t(`summary.${key}`)}</p><p className="mt-2 font-display text-3xl font-bold text-primary">{display(count(key))}</p></section>)}</div><div className="grid gap-5 xl:grid-cols-2">{distributions.map((key) => { const rows = Array.isArray(data?.[key]) ? data[key] as ApiRecord[] : []; const max = Math.max(...rows.map((row) => Number(row.total ?? 0)), 1); return <section key={key} className={card}><h2 className="font-display text-xl font-bold text-primary">{t(`summary.${key}`)}</h2>{rows.length ? <div className="mt-5 space-y-4">{rows.map((row, index) => { const label = String(row.label ?? t("emptyValue")); const amount = Number(row.total ?? 0); return <div key={`${label}-${index}`}><div className="mb-2 flex items-center justify-between gap-2 text-sm"><bdi className="font-semibold">{label}</bdi><span>{display(amount)}</span></div><div className="h-2.5 overflow-hidden rounded-full bg-background-alt" aria-hidden="true"><div className="h-full rounded-full bg-primary" style={{ width: `${100 * amount / max}%` }} /></div></div>; })}</div> : <p className="mt-5 text-sm text-foreground-muted">{t("noRecords")}</p>}</section>; })}</div></>}</div>;
}
