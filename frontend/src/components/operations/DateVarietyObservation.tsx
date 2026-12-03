import { useEffect, useRef, useState } from "react";
import { resizeImageForInference } from "@/lib/resizeForInference";
import type { QualityReview } from "@/lib/operations/workflow";

export default function DateVarietyObservation({ onPrediction }: { onPrediction: (result?: QualityReview["model"]) => void }) {
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const requestId = useRef(0);
  useEffect(() => () => { requestId.current++; }, []);

  async function classify() {
    if (!file) return;
    const current = ++requestId.current;
    setBusy(true);
    setStatus("");
    onPrediction(undefined);
    try {
      const image = await resizeImageForInference(file);
      const body = new FormData();
      body.append("image", image, "inspection.jpg");
      const response = await fetch("/api/classify", { method: "POST", body, signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw new Error("Classification is unavailable. You can still record your inspection.");
      const result = await response.json();
      if (!result.is_date || typeof result.variety !== "string") throw new Error("The classifier did not identify a date variety.");
      if (typeof result.model?.name !== "string" || typeof result.model?.version !== "string" ||
        typeof result.confidence !== "number" || !Number.isFinite(result.confidence) || result.confidence < 0 || result.confidence > 100)
        throw new Error("The classifier returned incomplete model evidence.");
      const digest = await crypto.subtle.digest("SHA-256", await image.arrayBuffer());
      if (current !== requestId.current) return;
      const evidenceRef = `sha256:${Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("")}`;
      onPrediction({ name: result.model.name, version: result.model.version, confidencePercent: result.confidence, evidenceRef, predictedVariety: result.variety });
      setStatus(`Classifier result ${result.variety} · ${result.confidence}%.`);
    } catch (error) {
      if (current === requestId.current) setStatus(error instanceof Error ? error.message : "Classification is unavailable.");
    } finally {
      if (current === requestId.current) setBusy(false);
    }
  }

  return <div className="grid gap-2">
    <label>Inspection photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => {
      requestId.current++;
      setBusy(false);
      onPrediction(undefined);
      setStatus("");
      setFile(event.target.files?.[0]);
    }} /></label>
    <button type="button" disabled={!file || busy} onClick={() => void classify()}>{busy ? "Classifying…" : "Predict date variety"}</button>
    {status && <p role="status">{status}</p>}
  </div>;
}
