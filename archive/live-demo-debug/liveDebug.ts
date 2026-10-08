"use client";

/**
 * liveDebug.ts
 *
 * Module-level ring-buffer store for the Live Demo debug panel.
 *
 * Design constraints:
 *  - Zero React state in the write path — safe to call from a setInterval closure.
 *  - useSyncExternalStore is the only React API used; only LiveDebugPanel subscribes.
 *  - All public write functions are no-ops when debug mode is disabled, so they
 *    can be imported unconditionally without any runtime overhead.
 *  - No thumbnails — metadata only (memory + toBlob overhead saved).
 */

import { useSyncExternalStore } from "react";
import type { LiveClassifyResult } from "@/components/layout/LiveDemoLayout";

// ─────────────────────────────────────────────────────────────────────────────
// Gating
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Evaluated once when the module is first imported on the client.
 * Returns true when NEXT_PUBLIC_LIVE_DEBUG="1" OR ?debug=1 is in the URL.
 */
let _debugEnabled: boolean | null = null;

export function isDebugEnabled(): boolean {
  if (typeof window === "undefined") return false;
  if (_debugEnabled !== null) return _debugEnabled;
  const envFlag = process.env.NEXT_PUBLIC_LIVE_DEBUG === "1";
  const urlFlag =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("debug") === "1";
  _debugEnabled = envFlag || urlFlag;
  return _debugEnabled;
}

// ─────────────────────────────────────────────────────────────────────────────
// Entry types
// ─────────────────────────────────────────────────────────────────────────────

export interface DebugEntryImg {
  /** Displayed-pixel width of the video element or bbox */
  w: number;
  /** Displayed-pixel height */
  h: number;
  /** JPEG blob size in bytes */
  bytes: number;
  /** MIME type, e.g. "image/jpeg" */
  mime: string;
}

export interface DebugEntryBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DebugEntryTiming {
  /** Time to produce the JPEG blob via canvas.toBlob (ms) */
  encodeMs: number | null;
  /** Time for the fetch call to complete (ms) */
  networkMs: number | null;
  /** encodeMs + networkMs (ms) */
  totalMs: number | null;
}

export interface DebugEntryStability {
  /** Value of consecutiveRef after this frame was processed */
  buffer: number;
  /** Whether setLiveResult was called for this frame */
  committed: boolean;
}

export type DebugEntryStatus = "pending" | "ok" | "error" | "aborted";

export interface DebugEntry {
  id: string;
  /** ISO 8601 timestamp */
  ts: string;
  source: "bbox-crop" | "full-frame";
  box: DebugEntryBox | null;
  img: DebugEntryImg;
  status: DebugEntryStatus;
  httpStatus?: number;
  timing: DebugEntryTiming;
  result?: {
    label: string;
    confidence: number;
    raw: LiveClassifyResult;
  };
  stability: DebugEntryStability;
  error?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Ring buffer
// ─────────────────────────────────────────────────────────────────────────────

const RING_CAP = 50;

/** Mutable ring buffer — never reassigned, contents mutated in place. */
let entries: DebugEntry[] = [];

// ─────────────────────────────────────────────────────────────────────────────
// useSyncExternalStore plumbing
// ─────────────────────────────────────────────────────────────────────────────

type Listener = () => void;
const listeners = new Set<Listener>();
const EMPTY_ENTRIES: DebugEntry[] = [];

function subscribe(cb: Listener): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Snapshot — a new array reference so React detects the change. */
function getSnapshot(): DebugEntry[] {
  return entries;
}

/** Server snapshot — always empty (no SSR debug data). */
function getServerSnapshot(): DebugEntry[] {
  return EMPTY_ENTRIES;
}

function notify(): void {
  // Schedule in a microtask so the calling code finishes first
  Promise.resolve().then(() => listeners.forEach((cb) => cb()));
}

// ─────────────────────────────────────────────────────────────────────────────
// Public read hook
// ─────────────────────────────────────────────────────────────────────────────

/**
 * React hook — call only from LiveDebugPanel.
 * Re-renders when a write function changes the store.
 */
export function useDebugEntries(): DebugEntry[] {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

// ─────────────────────────────────────────────────────────────────────────────
// Write API — safe to call from setInterval, no React dependency
// ─────────────────────────────────────────────────────────────────────────────

export interface StartPayload {
  source: DebugEntry["source"];
  box: DebugEntryBox | null;
  img: DebugEntryImg;
  encodeMs: number;
}

function generateId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback for environments without crypto.randomUUID
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export const debugLog = {
  /**
   * Create a new entry with status "pending" and return its id.
   * Returns "" if debug mode is disabled (all other methods are no-ops for "").
   */
  start(payload: StartPayload): string {
    if (!isDebugEnabled()) return "";

    const id = generateId();
    const entry: DebugEntry = {
      id,
      ts: new Date().toISOString(),
      source: payload.source,
      box: payload.box,
      img: payload.img,
      status: "pending",
      timing: {
        encodeMs: payload.encodeMs,
        networkMs: null,
        totalMs: null,
      },
      stability: {
        buffer: 0,
        committed: false,
      },
    };

    // Evict oldest if at cap
    if (entries.length >= RING_CAP) {
      entries.shift();
    }

    entries = [...entries, entry];
    notify();
    return id;
  },

  /**
   * Patch an existing entry by id.
   * No-op if id is "" (disabled) or not found.
   */
  update(id: string, patch: Partial<Omit<DebugEntry, "id" | "ts" | "source" | "box" | "img">>): void {
    if (!id || !isDebugEnabled()) return;
    const idx = entries.findIndex((e) => e.id === id);
    if (idx === -1) return;

    const updated = { ...entries[idx], ...patch };
    // Merge nested timing if provided
    if (patch.timing) {
      updated.timing = { ...entries[idx].timing, ...patch.timing };
    }
    // Merge nested stability if provided
    if (patch.stability) {
      updated.stability = { ...entries[idx].stability, ...patch.stability };
    }

    entries = [
      ...entries.slice(0, idx),
      updated,
      ...entries.slice(idx + 1),
    ];
    notify();
  },

  /** Clear all entries. */
  clear(): void {
    if (!isDebugEnabled()) return;
    entries = [];
    notify();
  },

  /**
   * Download all entries as a JSON file (thumbnails omitted — not stored).
   */
  export(): void {
    if (!isDebugEnabled()) return;
    const json = JSON.stringify(entries, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `live-debug-${Date.now()}.json`;
    a.click();
    // Revoke after a tick so the download can start
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
} as const;
