"use client";

import React, { useState, useRef, useCallback } from "react";
import {
  Upload,
  Scan,
  Sparkles,
  CheckCircle2,
  Cpu,
  ImageIcon,
  X,
  AlertCircle,
  BarChart2,
} from "lucide-react";
import SectionWrapper from "../layout/SectionWrapper";
import Container from "../layout/Container";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

interface ClassifiedVariety {
  name: string;
  origin: string;
  description: string;
  priceRange: string;
  avgPrice: string;
  texture: string;
  marketSource: string;
}

interface ClassifyApiResponse {
  variety: string;
  confidence: number;
  all_probabilities: Record<string, number>;
  error?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Variety database — class names match the model checkpoint exactly
// (Sagai / Mazafati — corrected from earlier placeholder)
// ─────────────────────────────────────────────────────────────────────────────

const SURVEY_VARIETIES: ClassifiedVariety[] = [
  {
    name: "Ajwa",
    origin: "Saudi Arabia",
    description:
      "Dark, soft, dense flesh with a rich flavor; carries religious and cultural significance as the 'Prophet's date.'",
    priceRange: "PKR 900 – 4,000 / kg",
    avgPrice: "PKR ~3,300 / kg",
    texture: "Dense & soft",
    marketSource: "Water Pump & Empress Market",
  },
  {
    name: "Amber",
    origin: "Saudi Arabia",
    description:
      "Large, soft, golden-brown dates with a mild flavor and fleshy pulp.",
    priceRange: "PKR 2,600 – 4,800 / kg",
    avgPrice: "PKR ~4,000 / kg",
    texture: "Soft & large",
    marketSource: "Water Pump & Empress Market",
  },
  {
    name: "Kalmi",
    origin: "Saudi Arabia",
    description:
      "Long, slender dates, semi-dry with a caramel-toned flesh.",
    priceRange: "PKR 2,600 – 3,200 / kg",
    avgPrice: "PKR ~2,970 / kg",
    texture: "Semi-dry & slender",
    marketSource: "Water Pump & Empress Market",
  },
  {
    name: "Sagai",
    origin: "Saudi Arabia",
    description:
      "Multi-toned dates with yellow crunchy tips and soft brown bodies; chewy & mild sweetness.",
    priceRange: "PKR 2,200 – 3,500 / kg",
    avgPrice: "PKR ~2,850 / kg",
    texture: "Chewy & crisp tips",
    marketSource: "Water Pump Market",
  },
  {
    name: "Rabbi",
    origin: "Balochistan, Pakistan",
    description:
      "Medium-soft texture with mild sweetness; a mid-range local favorite from Balochistan.",
    priceRange: "PKR 650 – 1,200 / kg",
    avgPrice: "PKR ~780 / kg",
    texture: "Medium-soft",
    marketSource: "Water Pump & Empress Market",
  },
  {
    name: "Zahedi",
    origin: "Iran",
    description:
      "Semi-dry, light golden-brown, firm texture with a mildly astringent taste. The most common everyday date.",
    priceRange: "PKR 400 – 800 / kg",
    avgPrice: "PKR ~625 / kg",
    texture: "Semi-dry & firm",
    marketSource: "Water Pump & Empress Market",
  },
  {
    name: "Mazafati",
    origin: "Iran",
    description:
      "Soft and moist, dark brown to black, sweet with a slight tang. Popular soft variety.",
    priceRange: "PKR 500 – 800 / kg",
    avgPrice: "PKR ~635 / kg",
    texture: "Soft & moist",
    marketSource: "Water Pump & Empress Market",
  },
  {
    name: "Mabroom",
    origin: "Saudi Arabia",
    description:
      "Firm, elongated, semi-dry with mild sweetness; a common everyday-premium choice.",
    priceRange: "PKR 900 – 4,000 / kg",
    avgPrice: "PKR ~3,390 / kg",
    texture: "Firm & elongated",
    marketSource: "Water Pump & Empress Market",
  },
];

const VARIETY_MAP = new Map(SURVEY_VARIETIES.map((v) => [v.name, v]));

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function getConfidenceColor(confidence: number): string {
  if (confidence >= 85) return "text-success";
  if (confidence >= 60) return "text-accent";
  return "text-foreground-muted";
}

function getBarColor(confidence: number): string {
  if (confidence >= 85) return "bg-success";
  if (confidence >= 60) return "bg-accent";
  return "bg-primary/40";
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export default function AIClassifierDemo() {
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [rawFile, setRawFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [scanning, setScanning] = useState<boolean>(false);
  const [scanStep, setScanStep] = useState<string>("");
  const [scanCompleted, setScanCompleted] = useState<boolean>(false);
  const [classifiedResult, setClassifiedResult] =
    useState<ClassifiedVariety | null>(null);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [allProbabilities, setAllProbabilities] = useState<Record<
    string,
    number
  > | null>(null);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── File handling ────────────────────────────────────────────────────────

  const handleFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) return;
    setRawFile(file);
    setFileName(file.name);
    setScanCompleted(false);
    setClassifiedResult(null);
    setConfidence(null);
    setAllProbabilities(null);
    setError(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      setUploadedImage(e.target?.result as string);
    };
    reader.readAsDataURL(file);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleRemoveImage = () => {
    setUploadedImage(null);
    setRawFile(null);
    setFileName("");
    setScanCompleted(false);
    setClassifiedResult(null);
    setConfidence(null);
    setAllProbabilities(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // ── Classification ───────────────────────────────────────────────────────

  const handleClassify = async () => {
    if (!uploadedImage || !rawFile) return;

    setScanning(true);
    setScanCompleted(false);
    setClassifiedResult(null);
    setConfidence(null);
    setAllProbabilities(null);
    setError(null);

    // Animate scan steps while the real request is in-flight
    const steps = [
      { text: "Initializing image pre-processing pipeline...", delay: 300 },
      { text: "Resizing & normalizing with ImageNet parameters...", delay: 900 },
      { text: "Running ResNet-50 Fold 2 CNN classifier...", delay: 1600 },
      { text: "Computing softmax probabilities across 8 classes...", delay: 2400 },
      { text: "Compiling classification report & price index...", delay: 3000 },
    ];

    const timers: ReturnType<typeof setTimeout>[] = [];
    steps.forEach((step) => {
      timers.push(setTimeout(() => setScanStep(step.text), step.delay));
    });

    // Build multipart form
    const form = new FormData();
    form.append("image", rawFile, rawFile.name);

    try {
      const res = await fetch("/api/classify", {
        method: "POST",
        body: form,
      });

      const data: ClassifyApiResponse = await res.json();

      if (!res.ok || data.error) {
        throw new Error(data.error ?? `Server responded with ${res.status}`);
      }

      const variety = VARIETY_MAP.get(data.variety) ?? null;
      setClassifiedResult(variety);
      setConfidence(data.confidence);
      setAllProbabilities(data.all_probabilities);
      setScanCompleted(true);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Unexpected error occurred.";
      setError(msg);
    } finally {
      timers.forEach(clearTimeout);
      setScanning(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // Derived: top-5 probabilities sorted descending
  // ─────────────────────────────────────────────────────────────────────────

  const sortedProbs = allProbabilities
    ? Object.entries(allProbabilities)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
    : null;

  // ─────────────────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <SectionWrapper
      id="demos"
      className="py-24 bg-background-alt/50 relative overflow-hidden"
    >
      {/* Decorative Blur */}
      <div className="absolute bottom-[-10%] right-[-10%] w-[350px] h-[350px] bg-accent/4 rounded-full blur-[100px] pointer-events-none" />

      <Container>
        <div className="text-center max-w-3xl mx-auto mb-16">
          <p className="font-body text-xs font-bold text-accent uppercase tracking-widest">
            Interactive Demonstration
          </p>
          <h2 className="font-display font-bold text-3xl sm:text-4xl text-primary mt-2">
            AI Date Variety Classifier
          </h2>
          <p className="font-body text-sm md:text-base text-foreground-muted mt-3">
            Upload an image of a date fruit and our ResNet-50 model will
            identify the variety with{" "}
            <span className="font-semibold text-primary">98.7% accuracy</span>.
            Pricing data sourced from the Karachi Dates Market Survey.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch max-w-5xl mx-auto">
          {/* ── Left Column: Image Upload ─────────────────────────────── */}
          <div className="lg:col-span-5 bg-white border border-border/10 rounded-3xl p-6 md:p-8 flex flex-col justify-between shadow-sm">
            <div className="flex flex-col gap-6">
              <h3 className="font-display font-semibold text-xl text-primary">
                Upload Date Image
              </h3>

              {!uploadedImage ? (
                /* Drop Zone */
                <div
                  onDrop={handleDrop}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onClick={() => fileInputRef.current?.click()}
                  className={`relative flex flex-col items-center justify-center gap-4 border-2 border-dashed rounded-2xl p-10 cursor-pointer transition-all duration-300 ${
                    isDragOver
                      ? "border-accent bg-accent/5 scale-[1.02]"
                      : "border-border/20 bg-background-alt/30 hover:border-primary/30 hover:bg-primary/5"
                  }`}
                >
                  <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center border border-primary/15">
                    <Upload
                      className={`h-7 w-7 transition-colors ${
                        isDragOver ? "text-accent" : "text-primary"
                      }`}
                    />
                  </div>
                  <div className="text-center">
                    <p className="font-body text-sm font-semibold text-primary">
                      {isDragOver ? "Drop image here" : "Drag & drop an image"}
                    </p>
                    <p className="font-body text-xs text-foreground-muted mt-1">
                      or click to browse — JPG, PNG, WebP
                    </p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileInput}
                    className="hidden"
                  />
                </div>
              ) : (
                /* Image Preview */
                <div className="relative rounded-2xl overflow-hidden border border-border/10 bg-background-alt/30">
                  <img
                    src={uploadedImage}
                    alt="Uploaded date sample"
                    className="w-full h-56 object-cover"
                  />
                  <button
                    onClick={handleRemoveImage}
                    disabled={scanning}
                    className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm border border-border/20 rounded-full p-1.5 text-foreground-muted hover:text-destructive hover:border-destructive/30 transition-colors cursor-pointer disabled:opacity-50"
                    aria-label="Remove image"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <div className="p-3 flex items-center gap-2">
                    <ImageIcon className="h-4 w-4 text-primary shrink-0" />
                    <span className="font-body text-xs text-foreground-muted truncate">
                      {fileName}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={handleClassify}
              disabled={scanning || !uploadedImage}
              className={`w-full btn-primary flex items-center justify-center gap-2 cursor-pointer mt-8 focus-ring-custom ${
                scanning || !uploadedImage ? "opacity-60 cursor-not-allowed" : ""
              }`}
            >
              <Scan className="h-5 w-5" />
              <span>{scanning ? "Classifying..." : "Classify Date Variety"}</span>
            </button>

            {/* Model Attribution */}
            <p className="font-body text-[10px] text-foreground-muted/60 text-center mt-3">
              ResNet-50 · Fold 2 · 98.7% validation accuracy
            </p>
          </div>

          {/* ── Right Column: Classification Results ──────────────────── */}
          <div className="lg:col-span-7 bg-white border border-border/10 rounded-3xl p-6 md:p-8 flex flex-col justify-center shadow-sm relative min-h-[350px]">
            {/* Initial State */}
            {!scanning && !scanCompleted && !error && (
              <div className="text-center py-12 flex flex-col items-center justify-center gap-4">
                <div className="w-16 h-16 rounded-full bg-background-alt flex items-center justify-center border border-border/10">
                  <Scan className="h-8 w-8 text-accent animate-pulse" />
                </div>
                <h3 className="font-display font-semibold text-lg text-primary">
                  Ready to Classify
                </h3>
                <p className="font-body text-xs text-foreground-muted max-w-[280px] leading-relaxed">
                  Upload an image of a date fruit and click &quot;Classify&quot; to
                  identify the variety and see market pricing.
                </p>
              </div>
            )}

            {/* Error State */}
            {!scanning && error && (
              <div className="flex flex-col items-center justify-center py-10 text-center gap-4">
                <div className="w-14 h-14 rounded-full bg-destructive/10 flex items-center justify-center border border-destructive/20">
                  <AlertCircle className="h-7 w-7 text-destructive" />
                </div>
                <div>
                  <h3 className="font-display font-semibold text-base text-primary">
                    Classification Failed
                  </h3>
                  <p className="font-body text-xs text-foreground-muted mt-1 max-w-[300px] leading-relaxed">
                    {error}
                  </p>
                </div>
                <p className="font-body text-[10px] text-foreground-muted/60 italic">
                  Make sure the inference server is running and try again.
                </p>
              </div>
            )}

            {/* Scanning State */}
            {scanning && (
              <div className="flex flex-col items-center justify-center py-8 text-center gap-6">
                {/* Laser Scan Graphic */}
                <div className="relative w-32 h-32 rounded-2xl bg-gradient-to-br from-primary/5 to-accent/5 flex items-center justify-center overflow-hidden border border-border/10">
                  <div className="absolute top-0 left-0 w-full h-[3px] bg-accent animate-scan-laser shadow-glow-accent" />
                  {uploadedImage ? (
                    <img
                      src={uploadedImage}
                      alt="Scanning"
                      className="w-full h-full object-cover opacity-60"
                    />
                  ) : (
                    <Sparkles className="h-10 w-10 text-primary animate-pulse" />
                  )}
                </div>
                <div>
                  <div className="flex items-center justify-center gap-2 font-display text-primary font-bold text-lg">
                    <Cpu className="h-5 w-5 text-accent animate-spin" />
                    <span>Analyzing Image...</span>
                  </div>
                  <p className="font-body text-xs text-foreground-muted mt-2 max-w-[280px]">
                    {scanStep}
                  </p>
                </div>
              </div>
            )}

            {/* Scan Completed State */}
            {!scanning && scanCompleted && classifiedResult && (
              <div className="flex flex-col gap-5">
                {/* Result Header */}
                <div className="flex items-center gap-3 border-b border-border/10 pb-4">
                  <CheckCircle2 className="h-6 w-6 text-success shrink-0" />
                  <div>
                    <h3 className="font-display font-bold text-lg text-primary">
                      Classification Report
                    </h3>
                    <p className="font-body text-[11px] text-foreground-muted mt-0.5">
                      ResNet-50 Fold 2 — 98.7% validation accuracy
                    </p>
                  </div>
                </div>

                {/* Identified Variety + Confidence */}
                <div className="bg-gradient-to-r from-primary/8 to-accent/5 border border-primary/15 rounded-2xl p-5">
                  <p className="font-body text-[10px] text-accent font-bold uppercase tracking-wider">
                    Identified Variety
                  </p>
                  <div className="flex items-end justify-between mt-1 flex-wrap gap-2">
                    <h4 className="font-display font-bold text-2xl text-primary">
                      {classifiedResult.name}
                    </h4>
                    {confidence !== null && (
                      <span
                        className={`font-body text-sm font-bold ${getConfidenceColor(confidence)}`}
                      >
                        {confidence.toFixed(1)}% confidence
                      </span>
                    )}
                  </div>
                  <p className="font-body text-xs text-foreground-muted mt-1">
                    Origin: {classifiedResult.origin}
                  </p>
                </div>

                {/* Probability Bars */}
                {sortedProbs && (
                  <div className="bg-background-alt/40 border border-border/8 rounded-2xl p-4">
                    <div className="flex items-center gap-1.5 mb-3">
                      <BarChart2 className="h-4 w-4 text-accent" />
                      <p className="font-body text-[10px] font-bold uppercase tracking-wider text-foreground-muted">
                        Top Class Probabilities
                      </p>
                    </div>
                    <div className="flex flex-col gap-2">
                      {sortedProbs.map(([name, prob]) => (
                        <div key={name} className="flex items-center gap-2">
                          <span className="font-body text-[11px] text-primary w-16 shrink-0 truncate">
                            {name}
                          </span>
                          <div className="flex-1 bg-border/15 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-700 ${getBarColor(prob)}`}
                              style={{ width: `${Math.min(prob, 100)}%` }}
                            />
                          </div>
                          <span className="font-body text-[10px] text-foreground-muted w-10 text-right shrink-0">
                            {prob.toFixed(1)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Specs Grid */}
                <div className="grid grid-cols-2 gap-3 font-body text-xs">
                  <div className="bg-background-alt/50 p-4 rounded-xl border border-border/6">
                    <p className="text-foreground-muted">Market Price Range:</p>
                    <p className="text-sm font-bold text-accent mt-1">
                      {classifiedResult.priceRange}
                    </p>
                    <p className="text-[10px] text-foreground-muted mt-0.5">
                      Avg: {classifiedResult.avgPrice}
                    </p>
                  </div>

                  <div className="bg-background-alt/50 p-4 rounded-xl border border-border/6">
                    <p className="text-foreground-muted">Texture Profile:</p>
                    <p className="text-sm font-bold text-primary mt-1">
                      {classifiedResult.texture}
                    </p>
                    <p className="text-[10px] text-foreground-muted mt-0.5">
                      Physical classification
                    </p>
                  </div>

                  <div className="col-span-2 bg-background-alt/50 p-4 rounded-xl border border-border/6">
                    <p className="text-foreground-muted">Description:</p>
                    <p className="text-sm font-medium text-primary mt-1 leading-relaxed">
                      {classifiedResult.description}
                    </p>
                  </div>
                </div>

                {/* Market Source */}
                <div className="bg-primary/5 border border-primary/10 rounded-xl p-4 text-[11px] font-body text-primary leading-relaxed">
                  <span className="font-bold">Market Source:</span>{" "}
                  {classifiedResult.marketSource}. Pricing data from Karachi
                  Dates Market Survey (Water Pump Dry Fruit Market & Empress
                  Market).
                </div>
              </div>
            )}

            {/* Completed but unknown variety (model returned a class not in DB) */}
            {!scanning && scanCompleted && !classifiedResult && !error && (
              <div className="text-center py-10 flex flex-col items-center gap-3">
                <AlertCircle className="h-8 w-8 text-accent" />
                <p className="font-body text-sm text-foreground-muted">
                  Variety identified but not found in database.
                </p>
              </div>
            )}
          </div>
        </div>
      </Container>
    </SectionWrapper>
  );
}
