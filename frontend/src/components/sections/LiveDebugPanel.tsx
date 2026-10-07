"use client";

/**
 * LiveDebugPanel — developer overlay for the Live Demo classify loop.
 *
 * Renders nothing (null) when debug mode is disabled.
 * Two parts:
 *   1. A toggle button rendered inside LiveDemoPanel's camera container
 *      (absolute bottom-left, z-40). Open/closed state lives here.
 *   2. A fixed full-height panel on the right side (z-[70]) showing
 *      every classify frame with timing, stability, and result.
 *
 * Uses useDebugEntries() which calls useSyncExternalStore — only THIS
 * component re-renders when the store changes, not LiveDemoPanel.
 */

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { Bug, X, Download, Trash2, ChevronRight, ChevronDown } from "lucide-react";
import { useDebugEntries, debugLog, isDebugEnabled } from "@/lib/liveDebug";
import type { DebugEntry } from "@/lib/liveDebug";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function formatTime(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  const ms = String(d.getMilliseconds()).padStart(3, "0");
  return `${hh}:${mm}:${ss}.${ms}`;
}

function kb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)}KB`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Status chip
// ─────────────────────────────────────────────────────────────────────────────

const STATUS_STYLES: Record<DebugEntry["status"], string> = {
  pending: "bg-yellow-500/20 text-yellow-300 border-yellow-500/30",
  ok:      "bg-green-500/20  text-green-300  border-green-500/30",
  error:   "bg-red-500/20    text-red-300    border-red-500/30",
  aborted: "bg-zinc-500/20   text-zinc-400   border-zinc-500/30",
};

function StatusChip({ status }: { status: DebugEntry["status"] }) {
  const label = status === "pending" ? "wait" : status;
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${STATUS_STYLES[status]}`}
    >
      {label}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Individual row
// ─────────────────────────────────────────────────────────────────────────────

function EntryRow({ entry }: { entry: DebugEntry }) {
  const [expanded, setExpanded] = useState(false);

  const toggle = useCallback(() => setExpanded((v) => !v), []);

  const label =
    entry.result
      ? `${entry.result.label} · ${Math.round(entry.result.confidence)}%`
      : entry.error
      ? entry.error.slice(0, 32)
      : "—";

  const totalMs =
    entry.timing.totalMs !== null
      ? `${Math.round(entry.timing.totalMs)}ms`
      : "—";

  const stability = entry.stability.committed
    ? <span className="text-green-400 text-[10px] font-semibold">shown</span>
    : entry.stability.buffer > 0
    ? <span className="text-yellow-400 text-[10px] font-semibold">held</span>
    : <span className="text-zinc-500 text-[10px]">—</span>;

  return (
    <div className="border-b border-white/5 last:border-0">
      {/* Summary row */}
      <button
        onClick={toggle}
        className="w-full text-left px-3 py-2 hover:bg-white/5 transition-colors flex items-start gap-2 group cursor-pointer"
      >
        {/* Chevron */}
        <span className="mt-0.5 text-zinc-500 group-hover:text-zinc-300 shrink-0">
          {expanded
            ? <ChevronDown className="w-3 h-3" />
            : <ChevronRight className="w-3 h-3" />}
        </span>

        <div className="flex-1 min-w-0 space-y-0.5">
          {/* Row 1: time · status · source */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-mono text-[10px] text-zinc-400 shrink-0">
              {formatTime(entry.ts)}
            </span>
            <StatusChip status={entry.status} />
            <span className="text-[10px] text-zinc-500">
              {entry.source === "bbox-crop" ? "crop" : "full"}
            </span>
            <span className="text-[10px] text-zinc-500 ml-auto shrink-0">
              {kb(entry.img.bytes)}
            </span>
            <span className="text-[10px] text-zinc-400 font-mono shrink-0">
              {totalMs}
            </span>
          </div>
          {/* Row 2: label · stability */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-zinc-200 truncate flex-1">
              {label}
            </span>
            {stability}
          </div>
        </div>
      </button>

      {/* Expanded JSON */}
      {expanded && (
        <pre className="mx-3 mb-2 p-2 rounded bg-black/50 text-[10px] text-zinc-300 font-mono overflow-x-auto whitespace-pre-wrap break-all border border-white/5">
          {JSON.stringify(entry, null, 2)}
        </pre>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────

export default function LiveDebugPanel() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    setEnabled(isDebugEnabled());
  }, []);

  if (!enabled) return null;

  return <LiveDebugPanelInner />;
}

/** Actual implementation — only mounted when debug is enabled. */
function LiveDebugPanelInner() {
  const [open, setOpen] = useState(false);
  const entries = useDebugEntries();

  const errorCount = useMemo(
    () => entries.filter((e) => e.status === "error").length,
    [entries]
  );

  const avgTotalMs = useMemo(() => {
    const done = entries.filter(
      (e) => e.timing.totalMs !== null && e.status !== "pending"
    );
    if (!done.length) return null;
    return Math.round(
      done.reduce((sum, e) => sum + (e.timing.totalMs ?? 0), 0) / done.length
    );
  }, [entries]);

  const handleExport = useCallback(() => debugLog.export(), []);
  const handleClear = useCallback(() => debugLog.clear(), []);

  // ── Toggle button — rendered inside the camera container (absolute pos)
  const toggleButton = (
    <button
      id="live-debug-toggle"
      onClick={() => setOpen((v) => !v)}
      title="Toggle debug panel"
      className={`
        absolute bottom-3 left-3 z-40
        flex items-center gap-1.5 px-2.5 py-2 rounded-xl
        bg-black/60 backdrop-blur-md border
        text-xs font-semibold transition-all cursor-pointer
        ${open
          ? "border-purple-400/50 text-purple-300"
          : errorCount > 0
          ? "border-red-500/40 text-red-300"
          : "border-white/10 text-white/60 hover:border-white/30 hover:text-white/90"}
      `}
    >
      <Bug className="w-3.5 h-3.5 shrink-0" />
      {errorCount > 0 && (
        <span className="bg-red-500 text-white rounded-full px-1 text-[9px] leading-4 font-bold">
          {errorCount}
        </span>
      )}
    </button>
  );

  // ── Fixed panel — portalled to document.body to escape stacking contexts
  const panel = open
    ? createPortal(
        <div
          id="live-debug-panel"
          className="
            fixed top-0 right-0 h-screen w-80 z-[70]
            bg-zinc-900/95 backdrop-blur-md
            border-l border-white/10
            flex flex-col shadow-2xl
            font-sans
          "
        >
          {/* Header */}
          <div className="flex items-center gap-2 px-3 py-2.5 border-b border-white/10 shrink-0">
            <Bug className="w-4 h-4 text-purple-400 shrink-0" />
            <span className="text-sm font-semibold text-white/90 flex-1">
              Live Debug
            </span>
            <button
              onClick={handleExport}
              title="Export JSON"
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Download className="w-3 h-3" />
              JSON
            </button>
            <button
              onClick={handleClear}
              title="Clear entries"
              className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-950/40 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setOpen(false)}
              title="Close panel"
              className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Summary bar */}
          <div className="flex items-center gap-3 px-3 py-1.5 bg-black/30 border-b border-white/5 shrink-0 text-[10px]">
            <span className="text-zinc-400">
              <span className="text-zinc-200 font-semibold">{entries.length}</span> frames
            </span>
            {avgTotalMs !== null && (
              <span className="text-zinc-400">
                avg <span className="text-zinc-200 font-semibold">{avgTotalMs}ms</span>
              </span>
            )}
            {errorCount > 0 && (
              <span className="text-red-400 font-semibold">{errorCount} errors</span>
            )}
            {entries.length === 0 && (
              <span className="text-zinc-600 italic">Waiting for frames…</span>
            )}
          </div>

          {/* Scrollable entry list (newest first) */}
          <div className="flex-1 overflow-y-auto overscroll-contain">
            {[...entries].reverse().map((e) => (
              <EntryRow key={e.id} entry={e} />
            ))}
          </div>
        </div>,
        document.body
      )
    : null;

  return (
    <>
      {toggleButton}
      {panel}
    </>
  );
}
