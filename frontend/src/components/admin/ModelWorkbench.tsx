"use client";

import WorkbenchTransfer from "./WorkbenchTransfer";
import WorkbenchModelDemo from "./WorkbenchModelDemo";
import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Database, Download, ImagePlus, LoaderCircle, Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import { assertImageAddition, exportDraft, importDraft, LIMITS, loadDraft, newDraft, resetCorruptDraft, saveDraft, validateImage, validateName, WorkbenchError, type DraftImage, type WorkbenchDraft } from "@/lib/model-workbench/storage";

const control = "min-h-11 w-full rounded-xl border border-border-light bg-white px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";
const secondary = "focus-ring-custom inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border-light bg-white px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/5 disabled:opacity-50";
const primary = "focus-ring-custom inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50";
const card = "rounded-2xl border border-border-light bg-white p-5 shadow-sm sm:p-6";
const errorCodes = ["storageUnavailable", "storageQuota", "storageFailed", "draftConflict", "draftCorrupt", "invalidName", "duplicateName", "tooManyVarieties", "unsupportedImage", "invalidImage", "imageTooLarge", "invalidDimensions", "duplicateImage", "conflictingImage", "datasetTooLarge", "tooManyImages", "invalidArchive"];

function Thumbnail({ image }: { image: DraftImage }) {
  const element = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const next = URL.createObjectURL(image.blob);
    if (element.current) element.current.src = next;
    return () => URL.revokeObjectURL(next);
  }, [image.blob]);
  // Original browser-local Blobs cannot be served through the Next image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={element} alt="" className="aspect-square w-full rounded-lg bg-background-light object-cover" />;
}

export default function ModelWorkbench({ ownerId, active = true, onPendingChange }: { ownerId: string; active?: boolean; onPendingChange?: (pending: boolean) => void }) {
  const t = useTranslations("modelWorkbench");
  const formatter = useFormatter();
  const [draft, setDraft] = useState<WorkbenchDraft | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [transferPending, setTransferPending] = useState(false);
  const [demoPending, setDemoPending] = useState(false);
  const [view, setView] = useState<"dataset" | "retraining" | "demo">("dataset");
  const [corrupt, setCorrupt] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("");
  const [renames, setRenames] = useState<Record<string, string>>({});
  const [storage, setStorage] = useState<{ usage?: number; quota?: number; persistent?: boolean }>({});
  const [storageSupported, setStorageSupported] = useState(false);
  const alive = useRef(true);
  const locked = useRef(false);
  const expectedRevision = useRef<number | null>(null);
  const importInput = useRef<HTMLInputElement>(null);

  function errorText(cause: unknown) {
    const code = cause && typeof cause === "object" && "code" in cause ? String(cause.code) : "storageFailed";
    return t(`errors.${errorCodes.includes(code) ? code : "storageFailed"}`);
  }

  async function refreshStorage() {
    if (!navigator.storage) return;
    try {
      const estimate = navigator.storage.estimate ? await navigator.storage.estimate() : {};
      const persistent = navigator.storage.persisted ? await navigator.storage.persisted() : undefined;
      if (alive.current) setStorage({ usage: estimate.usage, quota: estimate.quota, persistent });
    } catch { /* Storage estimates are advisory; draft errors are handled separately. */ }
  }

  useEffect(() => {
    let cancelled = false;
    alive.current = true;
    setStorageSupported(Boolean(navigator.storage?.persist));
    void (async () => {
      try {
        const restored = await loadDraft(ownerId);
        if (cancelled || !alive.current) return;
        expectedRevision.current = restored?.revision ?? null;
        setDraft(restored ?? newDraft(ownerId));
      } catch (cause) {
        if (!cancelled && alive.current) {
          setErrors([errorText(cause)]);
          setCorrupt(cause instanceof WorkbenchError && cause.code === "draftCorrupt");
        }
      }
      finally { if (!cancelled && alive.current) setLoaded(true); }
      if (!cancelled) await refreshStorage();
    })();
    return () => { cancelled = true; alive.current = false; };
    // The parent keys this component by administrator ID.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerId]);

  useEffect(() => {
    onPendingChange?.(unsaved || busy || transferPending || demoPending);
    return () => onPendingChange?.(false);
  }, [unsaved, busy, transferPending, demoPending, onPendingChange]);

  useEffect(() => {
    if (!unsaved && !busy && !transferPending && !demoPending) return;
    const preventLoss = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", preventLoss);
    return () => window.removeEventListener("beforeunload", preventLoss);
  }, [unsaved, busy, transferPending, demoPending]);

  async function run(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true); setErrors([]); setNotice("");
    try { await action(); }
    catch (cause) { if (alive.current) setErrors([errorText(cause)]); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  }

  async function persist(next: WorkbenchDraft) {
    if (!alive.current) return;
    setDraft(next); setUnsaved(true);
    try {
      const saved = await saveDraft(next, expectedRevision.current);
      if (!alive.current) return;
      expectedRevision.current = saved.revision;
      setDraft(saved); setUnsaved(false); setNotice(t("saved"));
    } catch (cause) { if (alive.current) setErrors(previous => [...previous, errorText(cause)]); }
    await refreshStorage();
  }

  async function reload() {
    if (unsaved && !window.confirm(t("confirmReload"))) return;
    await run(async () => {
      const restored = await loadDraft(ownerId);
      if (!alive.current) return;
      expectedRevision.current = restored?.revision ?? null;
      setDraft(restored ?? newDraft(ownerId)); setUnsaved(false); setCorrupt(false); setRenames({}); setNotice(t("restored"));
      await refreshStorage();
    });
  }

  function addVariety(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    void run(async () => {
      if (draft.varieties.length >= LIMITS.maxVarieties) { setErrors([t("errors.tooManyVarieties")]); return; }
      const cleanedName = validateName(name, draft.varieties);
      const next = { ...draft, varieties: [...draft.varieties, { id: crypto.randomUUID(), name: cleanedName, images: [] }] };
      // The storage contract also validates count/total limits before saving.
      await persist(next); if (alive.current) setName("");
    });
  }

  async function addImages(varietyId: string, files: File[]) {
    if (!draft) return;
    await run(async () => {
      let next = draft;
      const rejected: string[] = [];
      for (const file of files) {
        if (!alive.current) return;
        try {
          const image = await validateImage(file);
          assertImageAddition(next, varietyId, image);
          next = { ...next, varieties: next.varieties.map(variety => variety.id === varietyId ? { ...variety, images: [...variety.images, image] } : variety) };
        } catch (cause) { rejected.push(t("fileRejected", { name: file.name, reason: errorText(cause) })); }
      }
      if (!alive.current) return;
      setErrors(rejected);
      if (next !== draft) await persist(next);
    });
  }

  function download() {
    if (!draft) return;
    void run(async () => {
      const url = URL.createObjectURL(exportDraft(draft));
      const link = document.createElement("a");
      link.href = url; link.download = `agrovisoon-${draft.id}.avdataset`;
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(t("exported"));
    });
  }

  async function restoreBackup(file: File) {
    await run(async () => {
      const imported = await importDraft(file, ownerId);
      if (!alive.current || !window.confirm(t("confirmImport"))) return;
      await persist(imported); if (alive.current) setRenames({});
    });
  }

  const images = draft?.varieties.flatMap(variety => variety.images) ?? [];
  const bytes = images.reduce((sum, image) => sum + image.size, 0);
  const size = (value: number) => t("megabytes", { value: formatter.number(value / 1024 / 1024, { maximumFractionDigits: 1 }) });

  return <section className="space-y-5" aria-labelledby="workbench-heading" aria-busy={busy} data-testid="model-workbench">
    <div className={card}>
      <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">{t("eyebrow")}</p>
      <h1 id="workbench-heading" className="font-display text-2xl font-bold sm:text-3xl">{t("title")}</h1>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-foreground-muted">{t("description")}</p>
      <div className="mt-5 flex flex-wrap gap-2" aria-label={t("viewsLabel")}>
        {(["dataset", "retraining", "demo"] as const).map(item => <button type="button" key={item} onClick={() => setView(item)} className={`min-h-11 rounded-xl px-4 py-3 text-sm font-semibold ${view === item ? "bg-primary/10 text-primary" : "bg-background-light text-foreground-muted"}`} aria-current={view === item ? "page" : undefined}>{t(item)}</button>)}
      </div>
    </div>

    <div hidden={view !== "dataset"} className="space-y-5">
    {errors.length > 0 && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert"><ul className="list-inside list-disc space-y-1">{errors.map((error, index) => <li className="break-words" key={`${index}-${error}`}>{error}</li>)}</ul></div>}
    <p className="text-sm text-primary" aria-live="polite">{notice}</p>
    {!loaded && <div className={card} role="status"><LoaderCircle className="me-2 inline size-5 animate-spin" aria-hidden="true" />{t("loading")}</div>}
    {loaded && corrupt && <div className={`${card} space-y-3`}>
      <p className="text-sm text-foreground-muted">{t("corruptHelp")}</p>
      <button className={secondary} type="button" disabled={busy} onClick={() => {
        if (!window.confirm(t("confirmResetCorrupt"))) return;
        void run(async () => {
          const recovered = await resetCorruptDraft(ownerId);
          if (!alive.current) return;
          expectedRevision.current = recovered.revision;
          setDraft(recovered); setUnsaved(false); setCorrupt(false); setRenames({}); setNotice(t("saved"));
          await refreshStorage();
        });
      }}>{t("resetCorrupt")}</button>
    </div>}
    {loaded && !draft && <div className={`${card} space-y-3`}>
      <p className="text-sm text-foreground-muted">{t("loadFailed")}</p>
      <div className="flex flex-wrap gap-2"><button className={secondary} type="button" disabled={busy} onClick={() => void reload()}>{t("retryLoad")}</button><button className={secondary} type="button" disabled={busy} onClick={() => { setDraft(newDraft(ownerId)); setUnsaved(true); setErrors([]); }}>{t("continueSession")}</button></div>
    </div>}

    {draft && <>
      <div className={`${card} space-y-4`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><h2 className="flex items-center gap-2 font-display text-lg font-bold"><Database className="size-5 text-primary" aria-hidden="true" />{t("draftTitle")}</h2><p className="mt-2 text-sm text-foreground-muted">{t("summary", { varieties: formatter.number(draft.varieties.length), images: formatter.number(images.length), size: size(bytes) })}</p></div>
          <span className={`rounded-lg px-3 py-2 text-xs font-semibold ${unsaved ? "bg-amber-100 text-amber-900" : "bg-primary/10 text-primary"}`} role="status">{t(unsaved ? "unsaved" : draft.revision > 0 ? "savedStatus" : "newStatus")}</span>
        </div>
        <p className="text-sm leading-relaxed text-foreground-muted">{t("browserOnly")}</p>
        {unsaved && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t("unsavedHelp")}</p>}
        {storage.quota !== undefined && <p className="text-xs text-foreground-muted">{t("originStorage", { used: size(storage.usage ?? 0), quota: size(storage.quota) })}</p>}
        <p className="text-xs text-foreground-muted">{t(storage.persistent ? "persistentYes" : "persistentNo")}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} disabled={busy} onClick={download}><Download className="size-4" aria-hidden="true" />{t("export")}</button>
          <button type="button" className={secondary} disabled={busy} onClick={() => importInput.current?.click()}><Upload className="size-4" aria-hidden="true" />{t("import")}</button>
          <input ref={importInput} className="hidden" type="file" accept=".avdataset" aria-label={t("import")} onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void restoreBackup(file); }} />
          {unsaved && <button type="button" className={secondary} disabled={busy} onClick={() => void run(() => persist(draft))}>{t("retrySave")}</button>}
          <button type="button" className={secondary} disabled={busy} onClick={() => void reload()}><RefreshCw className="size-4" aria-hidden="true" />{t("reload")}</button>
          {storageSupported && !storage.persistent && <button type="button" className={secondary} disabled={busy} onClick={() => void run(async () => { const granted = await navigator.storage.persist(); if (alive.current) setNotice(t(granted ? "persistentGranted" : "persistentDenied")); await refreshStorage(); })}>{t("requestPersistence")}</button>}
          <button type="button" className={secondary} disabled={busy} onClick={() => { if (window.confirm(t("confirmClear"))) void run(async () => { await persist(newDraft(ownerId)); setRenames({}); }); }}><Trash2 className="size-4" aria-hidden="true" />{t("clear")}</button>
        </div>

      </div>



      <form className={card} onSubmit={addVariety}>
        <label className="mb-2 block text-sm font-semibold" htmlFor="new-variety-name">{t("newVariety")}</label>
        <div className="flex flex-col gap-3 sm:flex-row"><input id="new-variety-name" className={control} required maxLength={LIMITS.nameLength} value={name} onChange={event => setName(event.target.value)} disabled={busy} autoComplete="off" /><button type="submit" className={`${primary} shrink-0`} disabled={busy || !name.trim() || draft.varieties.length >= LIMITS.maxVarieties}><Plus className="size-4" aria-hidden="true" />{t("addVariety")}</button></div>
        <p className="mt-2 text-xs leading-relaxed text-foreground-muted">{t("labelsHelp")}</p>
        <p className="mt-2 text-xs text-foreground-muted">{t("limits", { varieties: formatter.number(LIMITS.maxVarieties), images: formatter.number(LIMITS.maxImages), imageSize: size(LIMITS.maxImageBytes), datasetSize: size(LIMITS.maxDatasetBytes), minimum: formatter.number(LIMITS.minDimension), maximum: formatter.number(LIMITS.maxDimension), pixels: formatter.number(LIMITS.maxPixels) })}</p>
      </form>

      {draft.varieties.length === 0 && <p className={`${card} text-sm text-foreground-muted`}>{t("empty")}</p>}
      {draft.varieties.map(variety => <article key={variety.id} className={`${card} space-y-4`} aria-labelledby={`heading-${variety.id}`}>
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 id={`heading-${variety.id}`} className="break-words font-display text-xl font-bold"><bdi>{variety.name}</bdi></h2><p className="mt-1 text-sm text-foreground-muted">{t("imageCount", { count: formatter.number(variety.images.length) })}</p></div><button type="button" className={secondary} disabled={busy} aria-label={t("removeVarietyNamed", { name: variety.name })} onClick={() => { if (window.confirm(t("confirmRemoveVariety", { name: variety.name }))) void run(() => persist({ ...draft, varieties: draft.varieties.filter(item => item.id !== variety.id) })); }}><Trash2 className="size-4" aria-hidden="true" />{t("removeVariety")}</button></div>
        <form className="flex flex-col gap-2 sm:flex-row sm:items-end" onSubmit={event => { event.preventDefault(); void run(async () => { const nextName = validateName(renames[variety.id] ?? variety.name, draft.varieties, variety.id); await persist({ ...draft, varieties: draft.varieties.map(item => item.id === variety.id ? { ...item, name: nextName } : item) }); }); }}>
          <div className="flex-1"><label className="mb-1 block text-xs font-semibold" htmlFor={`rename-${variety.id}`}>{t("varietyName")}</label><input id={`rename-${variety.id}`} className={control} value={renames[variety.id] ?? variety.name} required maxLength={LIMITS.nameLength} disabled={busy} onChange={event => setRenames(previous => ({ ...previous, [variety.id]: event.target.value }))} /></div><button type="submit" className={secondary} disabled={busy}>{t("saveName")}</button>
        </form>
        <div className="rounded-xl border border-dashed border-primary/30 bg-primary/5 p-4">
          <label className="mb-2 flex items-center gap-2 text-sm font-semibold text-primary" htmlFor={`images-${variety.id}`}><ImagePlus className="size-5" aria-hidden="true" />{t("addImages")}</label>
          <input id={`images-${variety.id}`} className="block max-w-full text-sm file:me-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-3 file:text-sm file:font-semibold file:text-white" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} aria-describedby={`formats-${variety.id}`} onChange={event => { const files = Array.from(event.target.files ?? []); event.target.value = ""; if (files.length) void addImages(variety.id, files); }} />
          <p id={`formats-${variety.id}`} className="mt-2 text-xs leading-relaxed text-foreground-muted">{t("formatsHelp")}</p>
        </div>
        {variety.images.length === 0 ? <p className="text-sm text-foreground-muted">{t("noImages")}</p> : <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{variety.images.map(image => <li key={image.id} className="min-w-0 rounded-xl border border-border-light p-2"><Thumbnail image={image} /><p className="mt-2 break-words text-xs font-semibold"><bdi>{image.name}</bdi></p><p className="mt-1 text-xs text-foreground-muted">{size(image.size)}</p><button type="button" className={`${secondary} mt-2 w-full px-2 text-xs`} disabled={busy} aria-label={t("removeImageNamed", { name: image.name })} onClick={() => { if (window.confirm(t("confirmRemoveImage", { name: image.name }))) void run(() => persist({ ...draft, varieties: draft.varieties.map(item => item.id === variety.id ? { ...item, images: item.images.filter(candidate => candidate.id !== image.id) } : item) })); }}>{t("removeImage")}</button></li>)}</ul>}
      </article>)}
      {busy && <p className="flex items-center gap-2 text-sm text-primary" role="status"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />{t("working")}</p>}
    </>}
    </div>
    <div hidden={view !== "retraining"}>{draft && <WorkbenchTransfer draft={draft} active={active && view === "retraining"} disabled={busy || unsaved} onPendingChange={setTransferPending} />}</div>
    <div hidden={view !== "demo"}><WorkbenchModelDemo active={active && view === "demo"} onPendingChange={setDemoPending} /></div>
  </section>;
}
