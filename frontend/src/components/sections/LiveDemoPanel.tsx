"use client";

import React from "react";
import { X, Camera as CameraIcon, Aperture } from "lucide-react";
import { useLiveDemo } from "../layout/LiveDemoLayout";
import CameraFeed from "./CameraFeed";

export default function LiveDemoPanel() {
  const { setIsLiveDemo, setCapturedImage } = useLiveDemo();

  return (
    // Full-bleed container — no padding, no header bar
    <div className="relative w-full h-full bg-black overflow-hidden">
      {/* ── Camera feed fills the whole panel ────────────────────────────── */}
      <CameraFeed
        fullScreen
        onCapture={(blob, url) => setCapturedImage({ blob, url })}
      />

      {/* ── Right-edge floating overlay ───────────────────────────────────
          A narrow column of icon buttons pinned to the right side.
          No nav bar — just icons with tooltips.                            */}
      <div className="absolute top-1/2 right-3 -translate-y-1/2 flex flex-col gap-3 z-10">
        {/* Camera label badge */}
        <div
          title="Live Camera"
          className="flex items-center justify-center w-10 h-10 rounded-xl bg-black/50 backdrop-blur-md border border-white/10 text-white/80 cursor-default"
        >
          <CameraIcon className="w-5 h-5" />
        </div>

        {/* Divider dot */}
        <div className="w-1.5 h-1.5 rounded-full bg-white/20 mx-auto" />

        {/* Exit Live Demo */}
        <button
          onClick={() => setIsLiveDemo(false)}
          title="Exit Live Demo"
          className="flex items-center justify-center w-10 h-10 rounded-xl bg-black/50 backdrop-blur-md border border-white/10 text-white/60 hover:text-red-400 hover:border-red-400/40 hover:bg-red-950/50 transition-all cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* ── Bottom hint — fades in on hover ──────────────────────────────── */}
      <div className="absolute bottom-5 left-0 right-0 flex justify-center pointer-events-none">
        <span className="text-[11px] text-white/40 tracking-widest uppercase font-medium select-none">
          Hover to capture
        </span>
      </div>
    </div>
  );
}
