"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Camera, LoaderCircle, RefreshCw, Upload } from "lucide-react";
import { CANDIDATE_CHUNK_BYTES, CANDIDATE_IMAGE_BYTES, parseCandidateArtifact, type CandidatePrediction, type CandidateState } from "@/lib/model-workbench/candidate-contract";
const card = "rounded-2xl border border-border-light bg-white p-5 shadow-sm sm:p-6";
const button = "focus-ring-custom inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border-light bg-white px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/5 disabled:opacity-50";
const input = "min-h-11 w-full rounded-xl border border-border-light bg-white px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";
const ROOT = "/api/admin/model-workbench/models";
type Job = { id: string; revision: number; receivedAt: string | null; status: string; trainingStatus: "not_started" | "in_progress" | "completed" | "failed"; trainingUpdatedAt: string | null };
class DemoError extends Error { constructor(readonly code: string) { super(code); } }
export default function WorkbenchModelDemo({ active, onPendingChange }: { active: boolean; onPendingChange?: (value: boolean) => void }) {
  const t = useTranslations("modelWorkbenchDemo"); const format = useFormatter();
  const [jobs, setJobs] = useState<Job[]>([]); const [selected, setSelected] = useState("");
  const [model, setModel] = useState<CandidateState | null>(null); const [metadata, setMetadata] = useState<File | null>(null); const [weights, setWeights] = useState<File | null>(null);
  const [image, setImage] = useState<File | null>(null); const preview = useRef<HTMLImageElement>(null); const [result, setResult] = useState<CandidatePrediction | null>(null);
  const [busy, setBusy] = useState(false); const [statusBusy, setStatusBusy] = useState(""); const [error, setError] = useState(""); const [progress, setProgress] = useState(0);
  const controller = useRef<AbortController | null>(null); const live = useRef(false); const locked = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null); const cameraInput = useRef<HTMLInputElement>(null);
  useEffect(() => { live.current = true; return () => { live.current = false; controller.current?.abort(); }; }, []);
  useEffect(() => { onPendingChange?.(busy || Boolean(statusBusy)); return () => onPendingChange?.(false); }, [busy, statusBusy, onPendingChange]);
  useEffect(() => { if (!image) return; const url = URL.createObjectURL(image); if (preview.current) preview.current.src = url; return () => URL.revokeObjectURL(url); }, [image]);
  const request = useCallback(async (url: string, init: RequestInit = {}) => {
    let response; try { response = await fetch(url, { ...init, credentials: "same-origin", cache: "no-store" }); } catch (cause) { if (init.signal?.aborted) throw cause; throw new DemoError("CANDIDATE_UNAVAILABLE"); }
    const data = await response.json().catch(() => ({})); if (!response.ok) throw new DemoError(data.code ?? "CANDIDATE_UNAVAILABLE"); return data;
  }, []);
  function report(cause: unknown) {
    const code = cause instanceof DemoError ? cause.code : "INVALID_ARTIFACT";
    setError(t(["UNAUTHENTICATED","ADMIN_FORBIDDEN","AUTH_UNAVAILABLE","FORBIDDEN"].includes(code) ? "sessionError" : code === "CANDIDATE_UNAVAILABLE" ? "offlineError" : code === "NOT_RECEIVED" || code === "NOT_FOUND" ? "receiptError" : code === "INVALID_STATE" ? "trainingStateError" : code === "MODEL_CHANGED" ? "changedError" : "invalidError"));
  }
  const refresh = useCallback(async (id: string, signal?: AbortSignal) => {
    const value = await request(`${ROOT}/${id}/model`, { signal }); if (live.current && !signal?.aborted) setModel(value as CandidateState);
  }, [request]);
  const refreshJobs = useCallback(async (signal?: AbortSignal) => {
    const value = await request("/api/admin/model-workbench/submissions", { signal });
    if (!live.current || signal?.aborted) return;
    const listed = value.jobs as Job[];
    const received = listed.filter(job => job.status === "received" && job.receivedAt);
    setJobs(listed); setSelected(previous => received.some(job => job.id === previous) ? previous : received[0]?.id ?? "");
  }, [request]);
  useEffect(() => {
    if (!active) return;
    const abort = new AbortController();
    void refreshJobs(abort.signal).catch(cause => { if (!abort.signal.aborted) report(cause); });
    const timer = setInterval(() => { void refreshJobs(abort.signal).catch(cause => { if (!abort.signal.aborted) report(cause); }); }, 12_000);
    return () => { clearInterval(timer); abort.abort(); };
    // Translated errors use the current locale without restarting requests.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, refreshJobs]);
  async function setTraining(id: string, status: Job["trainingStatus"]) {
    if (busy || statusBusy) return;
    setStatusBusy(id); setError("");
    try {
      await request(`/api/admin/model-workbench/submissions/${id}/training`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
      });
      await refreshJobs();
    } catch (cause) { if (live.current) report(cause); }
    finally { if (live.current) setStatusBusy(""); }
  }
  useEffect(() => {
    if (!active || !selected) return;
    const abort = new AbortController(); let timer: ReturnType<typeof setTimeout>; let delay = 5000;
    async function poll() { try { await refresh(selected, abort.signal); delay = 5000; } catch (cause) { if (!abort.signal.aborted) report(cause); delay = Math.min(delay * 2, 60000); } if (!abort.signal.aborted) timer = setTimeout(poll, delay); }
    void poll(); return () => { abort.abort(); clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, selected, refresh]);
  async function importModel() {
    if (locked.current || !selected || !metadata || !weights) return;
    locked.current = true; setBusy(true); setError(""); setProgress(0);
    const abort = new AbortController(); controller.current = abort; let importId = ""; const jobId = selected;
    try {
      if (metadata.size > 32 * 1024) throw new DemoError("INVALID_ARTIFACT");
      const artifact = parseCandidateArtifact(JSON.parse(await metadata.text()));
      if (!weights.name.endsWith(".safetensors") || weights.size !== artifact.weightsBytes || artifact.submissionId !== jobId) throw new DemoError("INVALID_ARTIFACT");
      const created = await request(`${ROOT}/${jobId}/imports`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(artifact), signal: abort.signal });
      importId = created.importId; if (created.chunkBytes !== CANDIDATE_CHUNK_BYTES || typeof importId !== "string") throw new DemoError("INVALID_ARTIFACT");
      for (let offset = 0; offset < weights.size; offset += CANDIDATE_CHUNK_BYTES) {
        let attempts = 0;
        while (true) { try { await request(`${ROOT}/${jobId}/imports/${importId}/chunks/${offset / CANDIDATE_CHUNK_BYTES}`, { method: "PUT", body: weights.slice(offset, offset + CANDIDATE_CHUNK_BYTES), signal: abort.signal }); break; } catch (cause) { if (abort.signal.aborted || !(cause instanceof DemoError) || cause.code !== "CANDIDATE_UNAVAILABLE" || ++attempts >= 3) throw cause; } }
        if (live.current) setProgress(Math.round(Math.min(offset + CANDIDATE_CHUNK_BYTES, weights.size) / weights.size * 100));
      }
      await request(`${ROOT}/${jobId}/imports/${importId}/finalize`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}", signal: abort.signal });
      if (live.current) { setResult(null); await refresh(jobId); }
    } catch (cause) {
      if (live.current && !abort.signal.aborted) report(cause);
      if (importId) await request(`${ROOT}/${jobId}/imports/${importId}/discard`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
      if (live.current) await refresh(jobId).catch(() => {});
    } finally { locked.current = false; if (live.current) setBusy(false); }
  }
  async function classify() {
    if (locked.current || !image || !model?.model || model.model.submissionId !== selected) return;
    const current = model.model; locked.current = true; setBusy(true); setResult(null); setError(""); const abort = new AbortController(); controller.current = abort;
    try {
      const prediction = await request(`${ROOT}/${selected}/classify?modelId=${current.modelId}`, { method: "POST", headers: { "Content-Type": image.type }, body: image, signal: abort.signal });
      if (prediction.modelId !== current.modelId || prediction.submissionId !== selected || prediction.revision !== current.revision) throw new DemoError("MODEL_CHANGED");
      if (live.current) setResult(prediction);
    } catch (cause) { if (live.current && !abort.signal.aborted) report(cause); } finally { locked.current = false; if (live.current) setBusy(false); }
  }
  function selectImage(file?: File) { setResult(null); setImage(null); if (!file) return; if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > CANDIDATE_IMAGE_BYTES || file.size < 1) { setError(t("imageError")); return; } setImage(file); setError(""); }
  const ready = model?.model?.submissionId === selected ? model.model : null;
  const receivedJobs = jobs.filter(job => job.status === "received" && job.receivedAt);
  const percent = (value: number) => format.number(value, { style: "percent", maximumFractionDigits: 1 });
  return <div className="space-y-5" data-testid="workbench-model-demo">
    <section className={`${card} space-y-4`}>
      <h2 className="font-display text-xl font-bold">{t("title")}</h2><p className="text-sm text-foreground-muted">{t("description")}</p>
      <label className="block text-sm font-semibold" htmlFor="candidate-submission">{t("submission")}</label>
      <select id="candidate-submission" className={input} disabled={busy || !receivedJobs.length} value={selected} onChange={event => { setSelected(event.target.value); setModel(null); setResult(null); setError(""); }}>
        {!receivedJobs.length && <option value="">{t("noReceived")}</option>}{receivedJobs.map(job => <option key={job.id} value={job.id}>{t("revision", { revision: format.number(job.revision) })} {'\u00b7'} {job.id}</option>)}
      </select>
      {selected && <button className={button} type="button" disabled={busy} onClick={() => void refresh(selected).catch(report)}><RefreshCw className="size-4" aria-hidden="true" />{t("refresh")}</button>}
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
      {model && <p className="text-sm" role="status">{t(model.state === "model_ready" ? "ready" : model.state === "model_invalid" ? (ready ? "invalidReplacement" : "invalid") : "awaiting")}</p>}
      {model?.lastError && ready && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900" role="status">{t("invalidReplacement")}</p>}
      {ready && <div className="space-y-2 text-sm"><p>{t("version")} <bdi className="break-all">{ready.modelId}</bdi></p><p>{t("revision", { revision: format.number(ready.revision) })} {'\u00b7'} {t("classCount", { count: format.number(ready.classCount) })}</p><p className="break-words">{ready.classes.map(c => <bdi key={c.id} className="me-3 inline-block">{c.name}</bdi>)}</p></div>}
    </section>
    <section className={`${card} space-y-4`} aria-labelledby="candidate-activity">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 id="candidate-activity" className="font-display text-lg font-bold">{t("activityTitle")}</h3><button className={button} type="button" disabled={Boolean(statusBusy)} onClick={() => void refreshJobs().catch(report)}><RefreshCw className="size-4" aria-hidden="true" />{t("activityRefresh")}</button></div>
      <p className="text-sm text-foreground-muted">{t("activityHelp")}</p>
      {!jobs.length && <p className="text-sm text-foreground-muted">{t("noSubmissions")}</p>}
      <ul className="space-y-3">{jobs.map(job => {
        const canTrack = ["queued", "downloading", "failed", "received"].includes(job.status);
        return <li key={job.id} className="space-y-2 rounded-xl border border-border-light p-4">
          <p className="break-all text-sm font-semibold">{t("revision", { revision: format.number(job.revision) })} {'\u00b7'} {job.id}</p>
          <p className="text-sm">{t(`delivery.${job.status as "uploading" | "queued" | "downloading" | "failed" | "received" | "cancelled" | "expired"}`)} {'\u00b7'} {t(`training.${job.trainingStatus ?? "not_started"}`)}</p>
          {job.status !== "received" && <p className="text-xs text-foreground-muted">{t("receiptPending")}</p>}
          {canTrack && <div className="flex flex-wrap gap-2">{job.trainingStatus !== "in_progress" && <button className={button} type="button" disabled={Boolean(statusBusy) || busy} onClick={() => void setTraining(job.id, "in_progress")}>{t("startTraining")}</button>}{job.trainingStatus === "in_progress" && <><button className={button} type="button" disabled={Boolean(statusBusy) || busy} onClick={() => void setTraining(job.id, "completed")}>{t("completeTraining")}</button><button className={button} type="button" disabled={Boolean(statusBusy) || busy} onClick={() => void setTraining(job.id, "failed")}>{t("failTraining")}</button></>}</div>}
        </li>;
      })}</ul>
    </section>
    <section className={`${card} space-y-4`}><h3 className="font-display text-lg font-bold">{t("importTitle")}</h3><p className="text-sm text-foreground-muted">{t("importHelp")}</p>
      <label className="block space-y-2 text-sm font-semibold"><span>{t("metadata")}</span><input className={`${input} block`} type="file" accept=".json,application/json" disabled={busy || !selected} onChange={event => setMetadata(event.target.files?.[0] ?? null)} /></label>
      <label className="block space-y-2 text-sm font-semibold"><span>{t("weights")}</span><input className={`${input} block`} type="file" accept=".safetensors" disabled={busy || !selected} onChange={event => setWeights(event.target.files?.[0] ?? null)} /></label>
      <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={busy || !selected || !metadata || !weights} onClick={() => void importModel()}><Upload className="size-4" aria-hidden="true" />{t("import")}</button>{busy && <button className={button} type="button" onClick={() => controller.current?.abort()}>{t("cancel")}</button>}</div>
      {busy && <p className="flex items-center gap-2 text-sm" role="status"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />{t("working", { progress: format.number(progress) })}</p>}
    </section>
    <section className={`${card} space-y-4`}><h3 className="font-display text-lg font-bold">{t("classifyTitle")}</h3><p className="text-sm text-foreground-muted">{t("ungated")}</p>
      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label={t("uploadImage")} disabled={busy || !ready} onChange={event => { selectImage(event.target.files?.[0]); event.target.value = ""; }} />
      <input ref={cameraInput} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="hidden" aria-label={t("camera")} disabled={busy || !ready} onChange={event => { selectImage(event.target.files?.[0]); event.target.value = ""; }} />
      <div className="flex flex-wrap gap-2"><button className={button} type="button" disabled={busy || !ready} onClick={() => fileInput.current?.click()}><Upload className="size-4" aria-hidden="true" />{t("uploadImage")}</button><button className={button} type="button" disabled={busy || !ready} onClick={() => cameraInput.current?.click()}><Camera className="size-4" aria-hidden="true" />{t("camera")}</button><button className={`${button} bg-primary text-white hover:bg-primary-hover`} type="button" disabled={busy || !ready || !image} onClick={() => void classify()}>{t("classify")}</button></div>
      {image && (
        // Browser-local selected originals use object URLs rather than the image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={preview} className="max-h-80 w-full rounded-xl bg-background-light object-contain" alt={t("preview")} />
      )}
      {result && result.modelId === ready?.modelId && result.submissionId === selected && <div className="space-y-4" aria-live="polite"><p className="text-xl font-bold"><bdi>{result.prediction.name}</bdi> {'\u00b7'} {percent(result.prediction.confidence)}</p><p className="break-all text-xs text-foreground-muted">{t("version")} <bdi>{result.modelId}</bdi> {'\u00b7'} {t("revision", { revision: format.number(result.revision) })}</p><ul className="space-y-3">{result.probabilities.map(item => <li key={item.id}><div className="mb-1 flex justify-between gap-3 text-sm"><bdi className="break-words">{item.name}</bdi><span>{percent(item.probability)}</span></div><progress className="h-2 w-full accent-primary" max={1} value={item.probability} aria-label={item.name} /></li>)}</ul></div>}
    </section>
  </div>;
}
