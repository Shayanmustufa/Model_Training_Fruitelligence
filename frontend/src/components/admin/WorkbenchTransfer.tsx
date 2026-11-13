"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { LoaderCircle, Pause, RefreshCw, Upload } from "lucide-react";
import { normalizeName, type WorkbenchDraft } from "@/lib/model-workbench/storage";

const ROOT = "/api/admin/model-workbench/submissions";
const CHUNK = 1024 * 1024;
const card = "rounded-2xl border border-border-light bg-white p-5 shadow-sm sm:p-6";
const button = "focus-ring-custom inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border-light px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/5 disabled:opacity-50";
const primary = `${button} bg-primary text-white hover:bg-primary-hover`;
const errorKeys: Record<string, string> = {
  UNAUTHENTICATED: "session", FORBIDDEN: "forbidden", CAPACITY_EXCEEDED: "capacity", DATABASE_CAPACITY: "capacity",
  INVALID_MANIFEST: "invalid", INVALID_IMAGE: "invalid", INVALID_CHUNK: "invalid", MANIFEST_CONFLICT: "mismatch",
  HASH_MISMATCH: "mismatch", INVALID_STATE: "state", BUSY: "busy", NOT_FOUND: "missing", EXPIRED: "expired",
  BODY_TOO_LARGE: "large", STORAGE_UNAVAILABLE: "network", NETWORK: "network", RESUME_MISMATCH: "resume",
  AUTH_UNAVAILABLE: "network", ADMIN_FORBIDDEN: "forbidden", REQUEST_TOO_LARGE: "large", INVALID_REQUEST: "invalid",
  REVISION_CONFLICT: "mismatch", SUBMISSION_EXPIRED: "expired", SUBMISSION_IMMUTABLE: "state",
  CHUNK_CONFLICT: "mismatch", IMAGE_IMMUTABLE: "state", UPLOAD_INCOMPLETE: "invalid",
  IMAGE_HASH_MISMATCH: "mismatch", TRANSFER_ACTIVE: "busy", LEASE_INVALID: "state", MANIFEST_HASH_MISMATCH: "mismatch",
};
type Job = {
  id: string; draftId: string; revision: number; status: string; expectedBytes: number; uploadedBytes: number;
  imageCount: number; createdAt: string; expiresAt: string; receivedAt: string | null;
  estimatedReadyAt: string | null; payloadPurgedAt: string | null; manifestSha256: string;
};
type Capacity = { limitBytes: number; reservedBytes: number; uploadedBytes: number; databaseBytes: number };
type Reply = { jobs?: Job[]; job?: Job; capacity?: Capacity; serverNow?: string; uploaded?: { imageId: string; index: number; sha256: string }[] };
type Snapshot = { manifest: ReturnType<typeof manifestFor>; images: WorkbenchDraft["varieties"][number]["images"] };
class TransferError extends Error { constructor(readonly code: string) { super(code); } }

function manifestFor(draft: WorkbenchDraft) {
  return { version: 1, draftId: draft.id, revision: draft.revision, varieties: draft.varieties.map(variety => ({
    id: variety.id, name: variety.name, images: variety.images.map(({ id, name, type, size, width, height, sha256 }) => ({ id, name, type, size, width, height, sha256 })),
  })) };
}
function snapshotFor(draft: WorkbenchDraft): Snapshot {
  return { manifest: manifestFor(draft), images: draft.varieties.flatMap(variety => variety.images.map(image => ({ ...image }))) };
}
async function sha256(blob: Blob) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())), value => value.toString(16).padStart(2, "0")).join("");
}

export default function WorkbenchTransfer({ draft, active = true, disabled = false, onPendingChange }: {
  draft: WorkbenchDraft; active?: boolean; disabled?: boolean; onPendingChange?: (pending: boolean) => void;
}) {
  const t = useTranslations("modelWorkbenchTransfer");
  const format = useFormatter();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [capacity, setCapacity] = useState<Capacity | null>(null);
  const [pollError, setPollError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ bytes: number; total: number; verified: number; images: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const offset = useRef(0);
  const alive = useRef(false);
  const lock = useRef(false);
  const upload = useRef<AbortController | null>(null);
  const snapshots = useRef(new Map<string, Snapshot>());
  const pending = useRef(onPendingChange);
  pending.current = onPendingChange;
  const bytes = draft.varieties.flatMap(variety => variety.images).reduce((sum, image) => sum + image.size, 0);
  const names = draft.varieties.map(variety => normalizeName(variety.name));
  const valid = draft.revision > 0 && draft.varieties.length > 0 && names.every(Boolean) && new Set(names).size === names.length && draft.varieties.every(variety => variety.images.length > 0);
  const size = (value: number) => t("megabytes", { value: format.number(value / 1024 / 1024, { maximumFractionDigits: 1 }) });
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });

  const request = useCallback(async (url: string, options: RequestInit = {}): Promise<Reply> => {
    let response: Response;
    try { response = await fetch(url, { ...options, cache: "no-store", credentials: "same-origin" }); }
    catch (cause) { if (options.signal?.aborted) throw cause; throw new TransferError("NETWORK"); }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new TransferError(body.code ?? (typeof body.error === "string" ? body.error : undefined) ?? (response.status === 401 ? "UNAUTHENTICATED" : "NETWORK"));
    if (body.serverNow) {
      const serverTime = Date.parse(body.serverNow);
      if (Number.isFinite(serverTime)) offset.current = serverTime - Date.now();
    }
    return body;
  }, []);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const result = await request(ROOT, { signal });
      if (!alive.current || signal?.aborted) return;
      setJobs(result.jobs ?? []); setCapacity(result.capacity ?? null); setPollError(false);
    } catch (cause) {
      if (alive.current && !signal?.aborted) {
        setPollError(true);
        if (cause instanceof TransferError && ["UNAUTHENTICATED", "ADMIN_FORBIDDEN"].includes(cause.code)) setError(cause.code);
      }
    }
  }, [request]);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; upload.current?.abort(); pending.current?.(false); };
  }, []);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    void Promise.resolve().then(() => refresh(controller.signal));
    const timer = setInterval(() => { void refresh(controller.signal); }, 12_000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [active, refresh]);
  const timedStatuses = ["queued", "downloading", "failed", "received"];
  const hasEstimate = jobs.some(job => timedStatuses.includes(job.status) && job.estimatedReadyAt);
  useEffect(() => {
    if (!active || !hasEstimate) return;
    const immediate = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearTimeout(immediate); clearInterval(timer); };
  }, [active, hasEstimate]);

  function mergeJob(job: Job) { if (alive.current) setJobs(previous => [job, ...previous.filter(item => item.id !== job.id)]); }
  async function action(operation: (controller: AbortController) => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    const controller = new AbortController(); upload.current = controller;
    setBusy(true); setError(null); pending.current?.(true);
    try { await operation(controller); }
    catch (cause) {
      if (alive.current && !controller.signal.aborted) setError(cause instanceof TransferError ? cause.code : "NETWORK");
    } finally {
      lock.current = false; upload.current = null;
      if (alive.current) { setBusy(false); pending.current?.(false); await refresh(); }
    }
  }
  async function submit(existing?: Job) {
    let snapshot = existing ? snapshots.current.get(existing.id) : undefined;
    if (!snapshot) {
      if (!valid || disabled || (existing && (existing.draftId !== draft.id || existing.revision !== draft.revision))) { setError("RESUME_MISMATCH"); return; }
      snapshot = snapshotFor(draft);
    }
    const frozen = snapshot;
    await action(async controller => {
      const signal = controller.signal;
      const post = (url: string, body: unknown) => request(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
      const created = await post(ROOT, frozen.manifest);
      if (!created.job || (existing && created.job.id !== existing.id)) throw new TransferError("RESUME_MISMATCH");
      const job = created.job;
      snapshots.current.set(job.id, frozen); mergeJob(job);
      if (job.status !== "uploading") return;
      const base = `${ROOT}/${encodeURIComponent(job.id)}`;
      const detail = await request(base, { signal });
      const uploaded = new Map((detail.uploaded ?? []).map(chunk => [`${chunk.imageId}:${chunk.index}`, chunk.sha256]));
      const total = frozen.images.reduce((sum, image) => sum + image.size, 0);
      let completed = 0;
      let verified = 0;
      if (alive.current) setProgress({ bytes: completed, total, verified, images: frozen.images.length });
      for (const image of frozen.images) {
        for (let start = 0, index = 0; start < image.size; start += CHUNK, index++) {
          signal.throwIfAborted();
          const chunk = image.blob.slice(start, start + CHUNK);
          const recorded = uploaded.get(`${image.id}:${index}`);
          if (recorded) {
            if (recorded !== await sha256(chunk)) throw new TransferError("HASH_MISMATCH");
          } else {
            await request(`${base}/images/${encodeURIComponent(image.id)}/chunks/${index}`, { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: chunk, signal });
          }
          completed += chunk.size;
          if (alive.current) setProgress({ bytes: completed, total, verified, images: frozen.images.length });
        }
        await post(`${base}/images/${encodeURIComponent(image.id)}/validate`, {});
        verified++;
        if (alive.current) setProgress({ bytes: completed, total, verified, images: frozen.images.length });
      }
      const finalized = await post(`${base}/finalize`, {});
      if (finalized.job) mergeJob(finalized.job);
      snapshots.current.delete(job.id);
    });
  }
  async function cancel(job: Job) {
    if (!window.confirm(t("confirmCancel"))) return;
    await action(async controller => {
      const result = await request(`${ROOT}/${encodeURIComponent(job.id)}/cancel`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: true }), signal: controller.signal });
      if (result.job) mergeJob(result.job);
      snapshots.current.delete(job.id);
    });
  }
  function remaining(job: Job) {
    if (!timedStatuses.includes(job.status) || !job.estimatedReadyAt) return null;
    const deadline = Date.parse(job.estimatedReadyAt);
    if (!Number.isFinite(deadline)) return null;
    const seconds = Math.max(0, Math.ceil((deadline - (now + offset.current)) / 1000));
    if (!seconds) return t("elapsed");
    return t("countdown", { minutes: format.number(Math.floor(seconds / 60), { minimumIntegerDigits: 2 }), seconds: format.number(seconds % 60, { minimumIntegerDigits: 2 }) });
  }
  const statusKeys: Record<string, string> = { uploading: "uploading", queued: "queued", downloading: "downloading", received: "received", failed: "failed", cancelled: "cancelled", expired: "expired" };
  return <section className={`${card} space-y-4`} aria-labelledby="transfer-heading" data-testid="workbench-transfer">
    <div><h2 id="transfer-heading" className="font-display text-xl font-bold">{t("title")}</h2><p className="mt-2 max-w-3xl text-sm leading-relaxed text-foreground-muted">{t("description")}</p></div>
    <p className="text-xs leading-relaxed text-foreground-muted">{t("retention")}</p>
    {capacity ? <div className="space-y-1 rounded-xl bg-background-light p-3 text-sm"><p>{t("capacity", { staged: size(capacity.uploadedBytes), reserved: size(capacity.reservedBytes), limit: size(capacity.limitBytes) })}</p><p className="text-xs text-foreground-muted">{t("database", { size: size(capacity.databaseBytes) })}</p></div> : <p className="text-sm text-foreground-muted">{t("capacityUnknown")}</p>}
    <p className="text-sm text-foreground-muted">{t("submissionSize", { size: size(bytes) })}</p>
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{t(`errors.${errorKeys[error] ?? "generic"}`)}{error === "UNAUTHENTICATED" && <> <a href="/admin/login" className="underline">{t("signIn")}</a></>}</p>}
    {pollError && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t("pollError")}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={primary} disabled={busy || disabled || !valid} onClick={() => void submit()}><Upload className="size-4" aria-hidden="true" />{t("retrain")}</button>
      {busy && <button type="button" className={button} onClick={() => upload.current?.abort()}><Pause className="size-4" aria-hidden="true" />{t("pause")}</button>}
      <button type="button" className={button} disabled={busy} onClick={() => void refresh()}><RefreshCw className="size-4" aria-hidden="true" />{t("refresh")}</button>
    </div>
    {!valid && <p className="text-xs text-foreground-muted">{t("validHelp")}</p>}
    {progress && <div className="space-y-2"><progress className="h-2 w-full accent-primary" value={progress.bytes} max={progress.total || 1} aria-label={t("progressLabel")} /><p className="text-xs text-foreground-muted" role="status">{t("progress", { uploaded: size(progress.bytes), total: size(progress.total), verified: format.number(progress.verified), images: format.number(progress.images) })}</p></div>}
    {busy && <p className="flex items-center gap-2 text-sm text-primary" role="status"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />{t("working")}</p>}
    <h3 className="pt-2 text-sm font-semibold">{t("jobs")}</h3>
    {jobs.length === 0 && <p className="text-sm text-foreground-muted">{t(pollError ? "jobsUnavailable" : "noJobs")}</p>}
    <ul className="space-y-3">{jobs.map(job => {
      const estimate = remaining(job);
      const estimateDate = estimate && job.estimatedReadyAt ? date(job.estimatedReadyAt) : null;
      const canResume = snapshots.current.has(job.id) || (valid && job.draftId === draft.id && job.revision === draft.revision);
      const cancellable = ["uploading", "queued", "downloading", "received", "failed"].includes(job.status) && !job.payloadPurgedAt;
      return <li key={job.id} className="space-y-2 rounded-xl border border-border-light p-4">
        <p className="break-words text-sm font-semibold">{t("job", { id: job.id.slice(0, 8), revision: format.number(job.revision) })}</p>
        <p className="text-sm text-primary">{t(`status.${statusKeys[job.status] ?? "unknown"}`)}</p>
        <p className="text-xs text-foreground-muted">{t("jobSize", { size: size(job.expectedBytes), count: format.number(job.imageCount), date: date(job.createdAt) })}</p>
        {!job.receivedAt && !["expired", "cancelled"].includes(job.status) && <p className="text-xs text-foreground-muted">{t("expires", { date: date(job.expiresAt) })}</p>}
        {estimateDate && <p className="text-sm font-semibold">{t("estimatedReadyAt", { date: estimateDate })}</p>}
        {estimate && <p className="text-sm" role="timer" aria-live="off">{estimate}</p>}
        {job.receivedAt && <p className="text-xs text-foreground-muted">{t("receipt", { date: date(job.receivedAt) })}</p>}
        {job.payloadPurgedAt && <p className="text-xs text-foreground-muted">{t("purged")}</p>}
        <div className="flex flex-wrap gap-2">{job.status === "uploading" && <button type="button" className={button} disabled={busy || disabled || !canResume} onClick={() => void submit(job)}>{t("resume")}</button>}{cancellable && <button type="button" className={button} disabled={busy} onClick={() => void cancel(job)}>{t("cancel")}</button>}</div>
        {job.status === "uploading" && !canResume && <p className="text-xs text-foreground-muted">{t("resumeHelp")}</p>}
      </li>;
    })}</ul>
  </section>;
}
