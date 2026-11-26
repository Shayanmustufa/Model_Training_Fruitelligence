"use client";

import { useState } from "react";
import { Apple, Scan } from "lucide-react";
import { useLiveDemo } from "../layout/LiveDemoLayout";
import AIClassifierDemo from "./AIClassifierDemo";
import FruitClassifierDemo from "./FruitClassifierDemo";

export default function ClassifierSwitcher() {
  const [mode, setMode] = useState<"dates" | "fruits">("dates");
  const { setIsLiveDemo } = useLiveDemo();

  function choose(next: "dates" | "fruits") {
    setIsLiveDemo(false);
    setMode(next);
  }

  return (
    <>
      <div className="bg-background-alt/50 px-4 pt-10 text-center">
        <div className="inline-flex rounded-xl bg-white p-1 shadow-sm" role="group" aria-label="Classifier type">
          <button type="button" onClick={() => choose("dates")} aria-pressed={mode === "dates"} className={`flex items-center gap-2 rounded-lg px-5 py-2.5 font-body text-sm font-semibold focus-ring-custom ${mode === "dates" ? "bg-primary text-white" : "text-primary hover:bg-primary/5"}`}><Scan className="h-4 w-4" /> Date varieties</button>
          <button type="button" onClick={() => choose("fruits")} aria-pressed={mode === "fruits"} className={`flex items-center gap-2 rounded-lg px-5 py-2.5 font-body text-sm font-semibold focus-ring-custom ${mode === "fruits" ? "bg-primary text-white" : "text-primary hover:bg-primary/5"}`}><Apple className="h-4 w-4" /> Other fruits</button>
        </div>
      </div>
      {mode === "dates" ? <AIClassifierDemo /> : <FruitClassifierDemo />}
    </>
  );
}
