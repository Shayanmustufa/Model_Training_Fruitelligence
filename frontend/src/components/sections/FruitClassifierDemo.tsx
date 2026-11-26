"use client";

import { useEffect, useState } from "react";
import { Camera, CheckCircle2, ImageIcon, Scan, Upload, X } from "lucide-react";
import CameraFeed from "./CameraFeed";
import Container from "../layout/Container";
import SectionWrapper from "../layout/SectionWrapper";
import { resizeImageForInference } from "@/lib/resizeForInference";

type FruitResult = {
  variety: string | null;
  confidence: number;
  all_probabilities: Record<string, number> | null;
  is_fruit: boolean;
  quality: { label: string; confidence: number; all_probabilities: Record<string, number> } | null;
  message?: string;
  non_fruit_reason?: string;
  error?: string;
};

const gradeLabels: Record<string, string> = {
  A_grade: "Grade A",
  B_grade: "Grade B",
  Rotten: "Rotten",
};

export default function FruitClassifierDemo() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [input, setInput] = useState<"upload" | "camera">("upload");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FruitResult | null>(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function selectFile(next: File, suppliedPreview?: string) {
    setFile(next);
    setPreview(suppliedPreview ?? URL.createObjectURL(next));
    setResult(null);
    setError(null);
  }

  async function classify() {
    if (!file) { setError("Choose or capture a fruit image first."); return; }
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const image = await resizeImageForInference(file);
      if (!image.size || image.size > 2 * 1024 * 1024) {
        throw new Error("This image is too large to classify. Choose a smaller image.");
      }
      const form = new FormData();
      form.append("image", image, "fruit.jpg");
      const response = await fetch("/api/classify/fruits", { method: "POST", body: form });
      const data = await response.json() as FruitResult;
      if (!response.ok || data.error) throw new Error(data.error || "Fruit classification failed.");
      setResult(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Fruit classification failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionWrapper id="demos" className="py-24 bg-background-alt/50">
      <Container>
        <div className="mx-auto max-w-3xl text-center mb-12">
          <h2 className="font-display font-bold text-3xl sm:text-4xl text-primary">AI Fruit Classifier</h2>
          <p className="font-body text-sm md:text-base text-foreground-muted mt-3">
            Identify an apple, banana, or guava and check its quality with the Fruitelligence model.
          </p>
        </div>

        <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-12">
          <div className="rounded-2xl bg-white p-6 shadow-sm lg:col-span-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-xl font-semibold text-primary">Fruit image</h3>
              <div className="flex rounded-xl bg-background-alt/70 p-1" role="group" aria-label="Image source">
                <button type="button" onClick={() => setInput("upload")} disabled={busy} aria-pressed={input === "upload"} className={`rounded-lg px-3 py-2 text-xs font-semibold focus-ring-custom ${input === "upload" ? "bg-white text-primary shadow-sm" : "text-foreground-muted hover:text-primary"}`}><Upload className="inline h-4 w-4 mr-1" /> File</button>
                <button type="button" onClick={() => setInput("camera")} disabled={busy} aria-pressed={input === "camera"} className={`rounded-lg px-3 py-2 text-xs font-semibold focus-ring-custom ${input === "camera" ? "bg-white text-primary shadow-sm" : "text-foreground-muted hover:text-primary"}`}><Camera className="inline h-4 w-4 mr-1" /> Camera</button>
              </div>
            </div>

            {input === "camera" && !preview ? (
              <div className="mt-6 h-64"><CameraFeed disabled={busy} onCapture={(blob, url) => selectFile(new File([blob], "fruit-capture.jpg", { type: blob.type || "image/jpeg" }), url)} /></div>
            ) : preview ? (
              <div className="mt-6">
                <div className="relative overflow-hidden rounded-2xl bg-background-alt"><img src={preview} alt="Selected fruit" className="h-56 w-full object-cover" /><button type="button" onClick={() => { setFile(null); setPreview(null); setResult(null); }} disabled={busy} aria-label="Remove image" className="absolute right-3 top-3 rounded-full bg-white p-2 text-primary shadow-sm focus-ring-custom"><X className="h-4 w-4" /></button></div>
                <p className="mt-2 flex items-center gap-2 truncate text-xs text-foreground-muted"><ImageIcon className="h-4 w-4 shrink-0" />{file?.name}</p>
              </div>
            ) : (
              <label className="mt-6 flex min-h-56 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-primary/20 bg-background-alt/30 px-6 text-center hover:border-primary/50 focus-within:border-primary">
                <Upload className="h-8 w-8 text-primary" />
                <span className="font-body text-sm font-semibold text-primary">Choose a fruit image</span>
                <span className="font-body text-xs text-foreground-muted">JPG, PNG, or WebP</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => { const chosen = event.target.files?.[0]; if (chosen) selectFile(chosen); }} />
              </label>
            )}

            <button type="button" onClick={classify} disabled={busy || !file} className="btn-primary mt-6 flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 font-body text-sm font-semibold focus-ring-custom disabled:cursor-not-allowed disabled:opacity-50">
              <Scan className="h-5 w-5" />{busy ? "Classifying fruit…" : "Classify fruit"}
            </button>
          </div>

          <div aria-live="polite" className="rounded-2xl bg-white p-6 shadow-sm lg:col-span-7">
            <h3 className="font-display text-xl font-semibold text-primary">Classification result</h3>
            {error && <p role="alert" className="mt-6 rounded-xl bg-destructive/8 p-4 font-body text-sm text-destructive">{error}</p>}
            {!error && !result && <p className="mt-6 font-body text-sm text-foreground-muted">Choose or capture an image, then classify it to see the fruit and quality grade.</p>}
            {result && !result.is_fruit && <p className="mt-6 rounded-xl bg-background-alt p-4 font-body text-sm text-primary">{result.non_fruit_reason || result.message || "The model did not recognize a supported fruit."}</p>}
            {result?.is_fruit && result.variety && (
              <div className="mt-6 space-y-6">
                <div className="flex items-start gap-3"><CheckCircle2 className="mt-1 h-5 w-5 text-primary" /><div><p className="font-display text-2xl font-bold text-primary">{result.variety}</p><p className="font-body text-sm text-foreground-muted">Fruit confidence: {result.confidence.toFixed(1)}%</p></div></div>
                {result.quality && <div className="rounded-xl bg-background-alt p-4"><p className="font-body text-xs font-semibold uppercase tracking-wide text-foreground-muted">Quality grade</p><p className="mt-1 font-display text-xl font-semibold text-primary">{gradeLabels[result.quality.label] || result.quality.label}</p><p className="font-body text-sm text-foreground-muted">Grade confidence: {result.quality.confidence.toFixed(1)}%</p></div>}
                {result.all_probabilities && <div><p className="font-body text-sm font-semibold text-primary">Fruit probabilities</p><dl className="mt-3 space-y-2">{Object.entries(result.all_probabilities).map(([name, probability]) => <div key={name} className="flex justify-between gap-4 font-body text-sm"><dt className="text-foreground-muted">{name}</dt><dd className="font-semibold tabular-nums text-primary">{probability.toFixed(1)}%</dd></div>)}</dl></div>}
              </div>
            )}
          </div>
        </div>
      </Container>
    </SectionWrapper>
  );
}
