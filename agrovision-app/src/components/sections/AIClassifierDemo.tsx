"use client";

import React, { useState } from "react";
import { Scan, Sparkles, CheckCircle2, ChevronRight, Cpu } from "lucide-react";
import SectionWrapper from "../layout/SectionWrapper";
import Container from "../layout/Container";

interface DateSample {
  id: string;
  name: string;
  type: string;
  visualDescription: string;
  // Simulated ML Scan Results
  grade: "A" | "B" | "C";
  gradeLabel: string;
  moisture: string;
  defects: string;
  estimatedPrice: string;
  size: string;
}

export default function AIClassifierDemo() {
  const [selectedSample, setSelectedSample] = useState<string>("sample-1");
  const [scanning, setScanning] = useState<boolean>(false);
  const [scanStep, setScanStep] = useState<string>("");
  const [scanCompleted, setScanCompleted] = useState<boolean>(false);

  const samples: DateSample[] = [
    {
      id: "sample-1",
      name: "Sample A: Aseel Date",
      type: "Pakistani Variety",
      visualDescription: "Golden brown skin, oval shape, slight surface wrinkles.",
      grade: "A",
      gradeLabel: "Premium Export Grade",
      moisture: "16.4%",
      defects: "None detected (under 2% skin blemish)",
      estimatedPrice: "PKR 490 / kg",
      size: "3.8 cm (Large)",
    },
    {
      id: "sample-2",
      name: "Sample B: Ajwa Date",
      type: "Imported Variety",
      visualDescription: "Dark black surface, round shape, fine wrinkles.",
      grade: "A",
      gradeLabel: "Premium Al-Madinah Grade",
      moisture: "14.8%",
      defects: "None detected",
      estimatedPrice: "PKR 3,400 / kg",
      size: "2.6 cm (Medium-Round)",
    },
    {
      id: "sample-3",
      name: "Sample C: Begum Jangi Date",
      type: "Pakistani Variety",
      visualDescription: "Light amber skin, elongated body, soft texture profile.",
      grade: "B",
      gradeLabel: "Standard Market Grade",
      moisture: "21.2%",
      defects: "Subtle skin-separation (under 5%)",
      estimatedPrice: "PKR 420 / kg",
      size: "3.4 cm (Medium)",
    },
    {
      id: "sample-4",
      name: "Sample D: Dhakki Date",
      type: "Pakistani Variety",
      visualDescription: "Rich brown, fleshy, highly moist skin.",
      grade: "A",
      gradeLabel: "Premium Soft Grade",
      moisture: "23.5%",
      defects: "None detected",
      estimatedPrice: "PKR 780 / kg",
      size: "4.5 cm (Extra Large)",
    },
  ];

  const currentSample = samples.find((s) => s.id === selectedSample) || samples[0];

  const handleStartScan = () => {
    setScanning(true);
    setScanCompleted(false);

    const steps = [
      { text: "Initializing High-Res Camera Feed...", delay: 600 },
      { text: "Extracting Shape, Aspect Ratio & Color Hues...", delay: 1300 },
      { text: "Running CNN Classifier for Skin Blemishes & Defects...", delay: 2000 },
      { text: "Assessing Moisture Absorption parameters via NIR...", delay: 2700 },
      { text: "Compiling Final Grade Assessment & Price Indexing...", delay: 3300 },
    ];

    steps.forEach((step) => {
      setTimeout(() => {
        setScanStep(step.text);
      }, step.delay);
    });

    setTimeout(() => {
      setScanning(false);
      setScanCompleted(true);
    }, 3800);
  };

  return (
    <SectionWrapper id="demos" className="py-24 bg-background-alt/50 relative overflow-hidden">
      {/* Decorative Blur */}
      <div className="absolute bottom-[-10%] right-[-10%] w-[350px] h-[350px] bg-accent/4 rounded-full blur-[100px] pointer-events-none" />

      <Container>
        <div className="text-center max-w-3xl mx-auto mb-16">
          <p className="font-body text-xs font-bold text-accent uppercase tracking-widest">Interactive Demonstration</p>
          <h2 className="font-display font-bold text-3xl sm:text-4xl text-primary mt-2">
            AI Date Quality Classifier
          </h2>
          <p className="font-body text-sm md:text-base text-foreground-muted mt-3">
            Test our computer vision classification system. Choose a date sample from our orchard cooperatives below to run a simulated scan.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch max-w-5xl mx-auto">
          {/* Left Column: Sample Selector */}
          <div className="lg:col-span-5 bg-white border border-border/10 rounded-3xl p-6 md:p-8 flex flex-col justify-between shadow-sm">
            <div className="flex flex-col gap-6">
              <h3 className="font-display font-semibold text-xl text-primary">Select Date Sample</h3>
              <div className="flex flex-col gap-3">
                {samples.map((sample) => (
                  <button
                    key={sample.id}
                    disabled={scanning}
                    onClick={() => {
                      setSelectedSample(sample.id);
                      setScanCompleted(false);
                    }}
                    className={`text-left p-4 rounded-xl border font-body transition-all flex items-center justify-between cursor-pointer focus-ring-custom ${
                      scanning ? "opacity-60 cursor-not-allowed" : ""
                    } ${
                      selectedSample === sample.id
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border/10 bg-white text-foreground hover:bg-background-alt/50"
                    }`}
                  >
                    <div>
                      <p className="font-bold text-sm">{sample.name}</p>
                      <p className="text-xs text-foreground-muted mt-0.5">{sample.type}</p>
                    </div>
                    <ChevronRight className={`h-4 w-4 transition-transform ${selectedSample === sample.id ? "rotate-90 text-primary" : "text-foreground-muted"}`} />
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handleStartScan}
              disabled={scanning}
              className={`w-full btn-primary flex items-center justify-center gap-2 cursor-pointer mt-8 focus-ring-custom ${
                scanning ? "opacity-75 cursor-not-allowed" : ""
              }`}
            >
              <Scan className="h-5 w-5" />
              <span>{scanning ? "Scanning in progress..." : "Scan Selected Date"}</span>
            </button>
          </div>

          {/* Right Column: Scan Results Simulator */}
          <div className="lg:col-span-7 bg-white border border-border/10 rounded-3xl p-6 md:p-8 flex flex-col justify-center shadow-sm relative min-h-[350px]">
            {/* Initial / Neutral State */}
            {!scanning && !scanCompleted && (
              <div className="text-center py-12 flex flex-col items-center justify-center gap-4">
                <div className="w-16 h-16 rounded-full bg-background-alt flex items-center justify-center border border-border/10">
                  <Scan className="h-8 w-8 text-accent animate-pulse" />
                </div>
                <h3 className="font-display font-semibold text-lg text-primary">Ready to Assess</h3>
                <p className="font-body text-xs text-foreground-muted max-w-[280px] leading-relaxed">
                  Select a sample and click the button to simulate the neural network quality classification.
                </p>
              </div>
            )}

            {/* Scanning State */}
            {scanning && (
              <div className="flex flex-col items-center justify-center py-8 text-center gap-6">
                {/* Simulated Laser Scan Graphic */}
                <div className="relative w-32 h-32 rounded-2xl bg-gradient-to-br from-primary/5 to-accent/5 flex items-center justify-center overflow-hidden border border-border/10">
                  <div className="absolute top-0 left-0 w-full h-[3px] bg-accent animate-scan-laser shadow-glow-accent" />
                  <Sparkles className="h-10 w-10 text-primary animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center justify-center gap-2 font-display text-primary font-bold text-lg">
                    <Cpu className="h-5 w-5 text-accent animate-spin" />
                    <span>Analyzing Sample...</span>
                  </div>
                  <p className="font-body text-xs text-foreground-muted mt-2 max-w-[280px]">
                    {scanStep}
                  </p>
                </div>
              </div>
            )}

            {/* Scan Completed State */}
            {!scanning && scanCompleted && (
              <div className="flex flex-col gap-6">
                {/* Result header */}
                <div className="flex items-center gap-3 border-b border-border/10 pb-4">
                  <CheckCircle2 className="h-6 w-6 text-success shrink-0" />
                  <div>
                    <h3 className="font-display font-bold text-lg text-primary">Classification Report</h3>
                    <p className="font-body text-[11px] text-foreground-muted mt-0.5">Assessed via AgroVision ML Model v1.2</p>
                  </div>
                </div>

                {/* Specs card */}
                <div className="grid grid-cols-2 gap-5 font-body text-xs">
                  <div className="bg-background-alt/50 p-4 rounded-xl border border-border/6">
                    <p className="text-foreground-muted">Assessed Quality Grade:</p>
                    <p className="text-sm font-bold text-primary mt-1">Grade {currentSample.grade}</p>
                    <p className="text-[10px] text-accent font-semibold uppercase tracking-wider mt-0.5">
                      {currentSample.gradeLabel}
                    </p>
                  </div>

                  <div className="bg-background-alt/50 p-4 rounded-xl border border-border/6">
                    <p className="text-foreground-muted">Estimated Market Price:</p>
                    <p className="text-sm font-bold text-accent mt-1">{currentSample.estimatedPrice}</p>
                    <p className="text-[10px] text-foreground-muted mt-0.5">Direct Farm Price Index</p>
                  </div>

                  <div className="bg-background-alt/50 p-4 rounded-xl border border-border/6">
                    <p className="text-foreground-muted">NIR Moisture Parameter:</p>
                    <p className="text-sm font-bold text-primary mt-1">{currentSample.moisture}</p>
                    <p className="text-[10px] text-foreground-muted mt-0.5">Target: 14% - 25%</p>
                  </div>

                  <div className="bg-background-alt/50 p-4 rounded-xl border border-border/6">
                    <p className="text-foreground-muted">Sizing Calibration:</p>
                    <p className="text-sm font-bold text-primary mt-1">{currentSample.size}</p>
                    <p className="text-[10px] text-foreground-muted mt-0.5">Based on longitudinal pixels</p>
                  </div>
                </div>

                {/* Sub-report details */}
                <div className="bg-primary/5 border border-primary/10 rounded-xl p-4 text-[11px] font-body text-primary leading-relaxed">
                  <span className="font-bold">Defect Report:</span> {currentSample.defects}. Sample exhibits visual signature consistent with healthy oases cultivation. Geo-reference logs trace this yield back to certified orchard co-ops.
                </div>
              </div>
            )}
          </div>
        </div>
      </Container>
    </SectionWrapper>
  );
}
