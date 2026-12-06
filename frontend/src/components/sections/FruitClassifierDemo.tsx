"use client";

import { useEffect, useState } from "react";
import { Camera, CheckCircle2, ImageIcon, Scan, Upload, X } from "lucide-react";
import { useTranslations } from "next-intl";
import CameraFeed from "./CameraFeed";
import HealthProfileModal from "./HealthProfileModal";
import { resizeImageForInference } from "@/lib/resizeForInference";
import { getFruitRecommendations, type UserProfile, type SingleConditionRecommendation } from "@/lib/healthRecommendations";
import { classifierTextKeys } from "@/lib/classifierTextKeys";

type FruitResult = {
  variety: string | null;
  confidence: number;
  all_probabilities: Record<string, number> | null;
  is_fruit: boolean;
  quality: { label: "A_grade" | "B_grade" | "Rotten"; confidence: number; all_probabilities: Record<string, number> } | null;
  message?: string;
  non_fruit_reason?: string;
  error?: string;
};

export default function FruitClassifierDemo({ profile, onProfileChange }: {
  profile: (UserProfile & { saved?: boolean }) | null;
  onProfileChange: (profile: UserProfile & { saved?: boolean }) => void;
}) {
  const t = useTranslations("fruitDemo");
  const tClass = useTranslations("ClassifierUI");
  const tHealth = useTranslations("healthRules");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [input, setInput] = useState<"upload" | "camera">("upload");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FruitResult | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const recommendation = result?.is_fruit && result.variety && result.quality?.label !== "Rotten"
    ? getFruitRecommendations(result.variety, profile) : null;

  function reason(item: SingleConditionRecommendation) {
    const separator = item.reason.indexOf(" — ");
    const source = separator < 0 ? "" : item.reason.slice(separator + 3).replace(/\.$/, "");
    const key = source && classifierTextKeys[source];
    return key ? tClass(key) : t("guidanceUnavailable");
  }

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  useEffect(() => {
    if (profile?.exists) return;
    let active = true;
    fetch("/api/profile", { cache: "no-store" })
      .then(async response => response.ok ? response.json() : null)
      .then(saved => { if (active && saved?.exists) onProfileChange(saved as UserProfile & { saved?: boolean }); })
      .catch(() => { /* The fruit classifier remains available without a profile. */ });
    return () => { active = false; };
  }, [profile, onProfileChange]);

  function selectFile(next: File, suppliedPreview?: string) {
    setFile(next);
    setPreview(suppliedPreview ?? URL.createObjectURL(next));
    setResult(null);
    setError(null);
  }

  async function classify() {
    if (!file) { setError(t("chooseFirst")); return; }
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const image = await resizeImageForInference(file);
      if (!image.size || image.size > 2 * 1024 * 1024) throw new Error(t("tooLarge"));
      const form = new FormData();
      form.append("image", image, "fruit.jpg");
      const response = await fetch("/api/classify/fruits", { method: "POST", body: form });
      const data = await response.json() as FruitResult;
      if (!response.ok || data.error) throw new Error(data.error || t("failed"));
      if (typeof data.is_fruit !== "boolean" || (data.is_fruit && (!data.variety || !Number.isFinite(data.confidence) || !data.quality || !["A_grade", "B_grade", "Rotten"].includes(data.quality.label) || !Number.isFinite(data.quality.confidence)))) throw new Error(t("qualityUnavailable"));
      setResult(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("failed"));
    } finally { setBusy(false); }
  }

  return <div className="relative py-8 sm:py-12">
    <HealthProfileModal isOpen={profileOpen} onClose={() => setProfileOpen(false)} onSaved={onProfileChange} mode="fruits" />
    <div className="mx-auto mb-10 max-w-3xl text-center">
      <h2 className="font-display text-3xl font-bold text-primary sm:text-4xl">{t("title")}</h2>
      <p className="mt-3 text-base leading-relaxed text-foreground-muted">{t("intro")}</p>
    </div>
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-12 lg:gap-8">
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-7 lg:col-span-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-xl font-semibold text-primary">{t("uploadTitle")}</h3>
          <div role="group" aria-label={t("source")} className="flex rounded-xl bg-background-alt p-1">
            {(["upload", "camera"] as const).map(item => <button key={item} type="button" onClick={() => setInput(item)} disabled={busy} aria-pressed={input === item}
              className={`min-h-11 rounded-lg px-3 text-sm font-semibold focus-ring-custom ${input === item ? "bg-surface text-primary shadow-sm" : "text-foreground-muted hover:text-primary"}`}>
              {item === "upload" ? <Upload className="me-1 inline size-4" aria-hidden="true" /> : <Camera className="me-1 inline size-4" aria-hidden="true" />}{t(item === "upload" ? "file" : "camera")}
            </button>)}
          </div>
        </div>
        {input === "camera" && !preview ? <div className="mt-6 h-64 sm:h-72"><CameraFeed disabled={busy} onCapture={(blob, url) => selectFile(new File([blob], "fruit-capture.jpg", { type: blob.type || "image/jpeg" }), url)} /></div>
          : preview ? <div className="mt-6"><div className="relative overflow-hidden rounded-xl bg-background-alt"><img src={preview} alt={t("selectedAlt")} className="h-56 w-full object-cover" />
              <button type="button" onClick={() => { setFile(null); setPreview(null); setResult(null); }} disabled={busy} aria-label={t("remove")} className="absolute end-3 top-3 grid size-11 place-items-center rounded-lg bg-surface text-primary shadow-sm focus-ring-custom"><X className="size-5" aria-hidden="true" /></button></div>
              <p className="mt-2 flex items-center gap-2 truncate text-xs text-foreground-muted"><ImageIcon className="size-4 shrink-0" aria-hidden="true" />{file?.name}</p></div>
          : <label className="mt-6 flex min-h-56 cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-primary/40 bg-background-alt/50 px-6 text-center focus-within:ring-2 focus-within:ring-ring">
              <Upload className="size-8 text-primary" aria-hidden="true" /><span className="text-sm font-semibold text-primary">{t("choose")}</span><span className="text-xs text-foreground-muted">{t("formats")}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={event => { const chosen = event.target.files?.[0]; if (chosen) selectFile(chosen); }} />
            </label>}
        <button type="button" onClick={classify} disabled={busy || !file} className="btn-primary mt-6 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold focus-ring-custom disabled:cursor-not-allowed disabled:opacity-50">
          <Scan className="size-5" aria-hidden="true" />{t(busy ? "classifying" : "classify")}
        </button>
        <button type="button" onClick={() => setProfileOpen(true)} disabled={busy} className="mt-3 min-h-11 w-full rounded-xl border border-border bg-background-alt/50 px-4 text-sm font-semibold text-primary hover:bg-primary/10 focus-ring-custom disabled:opacity-50">{t(profile?.exists ? "updateProfile" : "setProfile")}</button>
      </div>
      <div aria-live="polite" className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-7 lg:col-span-7">
        <h3 className="font-display text-xl font-semibold text-primary">{t("resultTitle")}</h3>
        {error && <p role="alert" className="mt-6 rounded-xl bg-destructive/10 p-4 text-sm text-destructive">{error}</p>}
        {!error && !result && <p className="mt-6 text-sm leading-relaxed text-foreground-muted">{t("idle")}</p>}
        {result && !result.is_fruit && <p className="mt-6 rounded-xl bg-background-alt p-4 text-sm text-foreground">{t("unsupported")}</p>}
        {result?.is_fruit && result.variety && <div className="mt-6 space-y-6">
          <div className="flex items-start gap-3"><CheckCircle2 className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" /><div><p className="font-display text-2xl font-bold text-primary">{result.variety}</p><p className="text-sm text-foreground-muted">{t("fruitConfidence", { confidence: result.confidence.toFixed(1) })}</p></div></div>
          {result.quality && <div className="rounded-xl bg-background-alt p-4"><p className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">{t("qualityLabel")}</p><p className="mt-1 font-display text-xl font-semibold text-primary">{t(`quality.${result.quality.label}`)}</p><p className="mt-1 text-sm text-foreground-muted">{t("gradeConfidence", { confidence: result.quality.confidence.toFixed(1) })}</p></div>}
          {result.quality?.label === "Rotten" ? <p role="note" className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm leading-relaxed text-foreground">{tClass("rottenFruitGuidance")}</p>
            : recommendation && <section aria-label={t("guidanceTitle")} className="space-y-3 rounded-xl border border-border bg-background-alt/50 p-4">
              <h4 className="font-display text-lg font-semibold text-primary">{t("guidanceTitle")}</h4>
              {!recommendation.hasProfile ? <p className="text-sm text-foreground-muted">{tClass("addHealthProfilePersonalizedFeedbackFruit")}</p>
                : recommendation.items.length === 0 ? <p className="text-sm text-foreground-muted">{t("noConcerns")}</p>
                  : <><p className="text-sm font-semibold text-foreground">{t(`status.${recommendation.overallStatus}`)}</p><ul className="space-y-3">{recommendation.items.map(item => <li key={item.key} className="rounded-lg border border-border bg-surface p-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-foreground">{tHealth(`${item.key}.label`)}</span><span className="rounded-md bg-primary/10 px-2 py-1 text-xs font-semibold text-primary">{t(`status.${item.status}`)}</span></div>
                    <p className="mt-2 leading-relaxed text-foreground-muted">{reason(item)}</p>
                  </li>)}</ul></>}
              <p className="text-xs leading-relaxed text-foreground-muted">{t("disclaimer")}</p>
            </section>}
          {result.all_probabilities && <div><p className="text-sm font-semibold text-primary">{t("probabilities")}</p><dl className="mt-3 space-y-2">{Object.entries(result.all_probabilities).map(([name, probability]) => <div key={name} className="flex justify-between gap-4 text-sm"><dt className="text-foreground-muted">{name}</dt><dd className="font-semibold tabular-nums text-primary">{probability.toFixed(1)}%</dd></div>)}</dl></div>}
        </div>}
      </div>
    </div>
  </div>;
}
