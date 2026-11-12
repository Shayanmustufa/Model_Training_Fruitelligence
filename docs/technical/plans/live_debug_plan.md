# Live Demo Debug Panel — Implementation Plan

## Goal

Add a developer debug panel to the Live Demo camera view that logs every frame
sent to `/api/classify` — including source type (crop vs full-frame), box
coordinates, blob size, latency breakdown, the classify result, and the
stability-buffer outcome. The panel is gated by `NEXT_PUBLIC_LIVE_DEBUG=1` or
`?debug=1` in the URL and must not affect performance or behavior when inactive.

---

## Design Decisions (confirmed via interview)

| Decision | Choice |
|---|---|
| Toggle position | **Bottom-left** of camera container (z-40) |
| Panel layout | **Fixed right panel**, `position: fixed, right-0, top-0, w-80, h-screen`, overlapping the LiveDemoLayout result panel (higher z-index) |
| Thumbnails | **Skipped** — metadata only (no `URL.createObjectURL`, no extra `toBlob`) |
| Server-Timing header | **Skipped** — client-side total time is enough |
| State isolation | `useSyncExternalStore` — only `LiveDebugPanel` subscribes; `LiveDemoPanel` and `CameraFeed` never re-render from debug state |

---

## Current Architecture (relevant excerpts)

### `LiveDemoPanel.tsx` classify loop

```
setInterval(500ms)
  ├─ captureFullFrame() or cropBox()
  ├─ fetch("/api/classify", { signal })
  ├─ data = await res.json()  ← keys: variety, confidence, all_probabilities, is_date
  └─ stability: prevClassRef + consecutiveRef (≥2 same → setLiveResult)
```

### Z-index layers in camera container

| Layer | Value |
|---|---|
| BBox canvas | z-5 |
| Status badges (fallback/FPS) | z-20 |
| Right-edge controls | z-30 |
| **Debug toggle button** | **z-40** (new) |
| **Debug panel** | **fixed, z-[70]** (new, above LiveDemoLayout z-[60]) |

### API response shape (`LiveClassifyResult`)

```ts
{
  variety: string;
  confidence: number;
  all_probabilities: Record<string, number>;
  is_date?: boolean;
  non_date_reason?: string | null;
  message?: string | null;
}
```

---

## Proposed Changes

### 1. `src/lib/liveDebug.ts` [NEW]

Module-level ring buffer (cap 50) backed by `useSyncExternalStore`.

```ts
// Entry shape
export interface DebugEntry {
  id: string;                  // crypto.randomUUID()
  ts: string;                  // new Date().toISOString()
  source: "bbox-crop" | "full-frame";
  box: { x: number; y: number; w: number; h: number } | null;
  img: { w: number; h: number; bytes: number; mime: string };
  status: "pending" | "ok" | "error" | "aborted";
  httpStatus?: number;
  timing: {
    encodeMs: number | null;   // canvas.toBlob duration
    networkMs: number | null;  // fetch roundtrip
    totalMs: number | null;    // encodeMs + networkMs
  };
  result?: {
    label: string;
    confidence: number;
    raw: LiveClassifyResult;
  };
  stability: {
    buffer: number;            // consecutiveRef value after this frame
    committed: boolean;        // whether setLiveResult was called
  };
  error?: string;
}
```

**Key API exported:**

```ts
// Read (React hook — only LiveDebugPanel calls this)
export function useDebugEntries(): DebugEntry[]

// Write (called from LiveDemoPanel's classify loop, no React dependency)
export const debugLog = {
  start(partial: StartPayload): string,          // returns id
  update(id: string, patch: Partial<DebugEntry>): void,
  clear(): void,
  export(): void,                                // downloads JSON (no thumbnails)
}
```

**Ring buffer eviction:** when cap exceeded, `shift()` oldest. No object URL
revocation needed (thumbnails skipped).

**Gating:** All writes are gated: `debugLog.start()` checks `isDebugEnabled()` 
at module level (evaluated once on import); if false, returns `""` and is a no-op.

```ts
function isDebugEnabled(): boolean {
  if (typeof window === "undefined") return false;
  if (process.env.NEXT_PUBLIC_LIVE_DEBUG === "1") return true;
  return new URLSearchParams(window.location.search).get("debug") === "1";
}
```

**`useSyncExternalStore` wiring:**

```ts
const listeners = new Set<() => void>();
function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
function notify() { listeners.forEach(cb => cb()); }

export function useDebugEntries(): DebugEntry[] {
  return useSyncExternalStore(subscribe, () => [...entries]);
}
```

---

### 2. `LiveDemoPanel.tsx` [MODIFY]

Refactor the classify interval body into a `classifyFrame` async helper to
keep instrumentation clean. The interval itself stays at 500 ms unchanged.

**Diff sketch:**

```diff
+import { debugLog } from "@/lib/liveDebug";

 // inside the setInterval callback:
+  const t0 = performance.now();
+  const isBbox = !isFallback && boxes.length > 0;

   let blob: Blob | null;
-  if (isFallback || boxes.length === 0) {
-    blob = await captureFullFrame(video);
+  let encodeStart = performance.now();
+  if (!isBbox) {
+    blob = await captureFullFrame(video);
   } else {
     blob = await cropBox(video, boxes[0], 0.1);
     if (!blob) blob = await captureFullFrame(video);
   }
+  const encodeMs = performance.now() - encodeStart;
+
   if (!blob) return;

+  const entryId = debugLog.start({
+    source: isBbox ? "bbox-crop" : "full-frame",
+    box: isBbox ? {
+      x: boxes[0].x1, y: boxes[0].y1,
+      w: boxes[0].x2 - boxes[0].x1, h: boxes[0].y2 - boxes[0].y1
+    } : null,
+    img: {
+      w: isBbox ? Math.round(boxes[0].x2 - boxes[0].x1) : video.videoWidth,
+      h: isBbox ? Math.round(boxes[0].y2 - boxes[0].y1) : video.videoHeight,
+      bytes: blob.size,
+      mime: blob.type || "image/jpeg",
+    },
+    encodeMs,
+  });

   busyRef.current = true;
   const controller = new AbortController();
   abortRef.current = controller;

   try {
+    const netStart = performance.now();
     const fd = new FormData();
     fd.append("image", blob, "frame.jpg");
-    const res = await fetch("/api/classify", { method: "POST", body: fd, signal: controller.signal });
+    const res = await fetch("/api/classify", {
+      method: "POST", body: fd, signal: controller.signal,
+      headers: { "X-Request-Id": entryId },
+    });
+    const networkMs = performance.now() - netStart;
+    debugLog.update(entryId, { httpStatus: res.status });

     if (!res.ok) throw new Error(`${res.status}`);
     const data: LiveClassifyResult = await res.json();
+    debugLog.update(entryId, {
+      status: "ok",
+      timing: { encodeMs, networkMs, totalMs: encodeMs + networkMs },
+      result: { label: data.variety, confidence: data.confidence, raw: data },
+    });

     if (data.is_date === false) {
       prevClassRef.current = null; consecutiveRef.current = 0;
+      debugLog.update(entryId, {
+        stability: { buffer: 0, committed: false },
+      });
       return;
     }

     if (data.variety && data.variety === prevClassRef.current) {
       consecutiveRef.current++;
       if (consecutiveRef.current >= 2) {
         setLiveResult(data); setIsLiveRetrying(false);
         const label = `${data.variety} · ${Math.round(data.confidence)}%`;
         labelOverridesRef.current.set(0, label);
+        debugLog.update(entryId, {
+          stability: { buffer: consecutiveRef.current, committed: true },
+        });
+      } else {
+        debugLog.update(entryId, {
+          stability: { buffer: consecutiveRef.current, committed: false },
+        });
       }
     } else {
       prevClassRef.current = data.variety ?? null;
       consecutiveRef.current = 1;
+      debugLog.update(entryId, {
+        stability: { buffer: 1, committed: false },
+      });
     }
   } catch (err: unknown) {
     const isAbort = (err as Error)?.name === "AbortError";
+    debugLog.update(entryId, {
+      status: isAbort ? "aborted" : "error",
+      error: (err as Error)?.message,
+      timing: { encodeMs, networkMs: null, totalMs: null },
+      stability: { buffer: consecutiveRef.current, committed: false },
+    });
     if (!isAbort) { setIsLiveRetrying(true); }
   } finally {
     busyRef.current = false; abortRef.current = null;
   }
```

**Mount `LiveDebugPanel` in JSX (gated):**

```diff
+import LiveDebugPanel from "./LiveDebugPanel";

 // in return JSX:
+  <LiveDebugPanel />  {/* renders nothing unless debug enabled */}
```

---

### 3. `src/components/sections/LiveDebugPanel.tsx` [NEW]

Gated component — renders `null` if `!isDebugEnabled()`.

**UI layout:**

```
[Bottom-left camera container, z-40]
  🐛 N errors  ← toggle button (absolute bottom-3 left-3)

[Fixed panel, right-0 top-0 h-screen w-80, z-[70], dark glass]
  ┌─────────────────────────────────────────────────────────┐
  │  🐛 Live Debug    [Export JSON] [Clear] [✕ Close]      │
  │  47 frames · avg 312ms · 2 errors                       │
  ├─────────────────────────────────────────────────────────│
  │  ▸ 20:35:10.441  ✓ ok   bbox-crop  22KB  318ms          │
  │    Ajwa · 87%   [shown]                                  │
  │  ▸ 20:35:09.921  ✓ ok   full-frame 48KB  290ms          │
  │    Ajwa · 84%   [held]                                   │
  │  ▸ 20:35:09.421  ✗ err  bbox-crop  18KB  -              │
  │    Network error                                          │
  │  ...scrollable...                                         │
  └─────────────────────────────────────────────────────────┘
```

**Row fields:** `HH:MM:SS.mmm` | status chip | source | `NKB` | `Nms` | `label · N%` | `shown`(green) / `held`(yellow)

**Expand on row click** → shows raw JSON of that entry.

**Toggle button** renders inside `LiveDemoPanel`'s outer div (absolute positioned), manages `open` state with `useState` inside `LiveDebugPanel`.

**Error count badge:** counts entries where `status === "error"`.

---

### 4. `route.ts` [MODIFY — minimal]

No change needed (server-side timing skipped per decision). Zero diff.

---

### 5. `.env.local.example` [MODIFY]

```diff
+# Debug: set to "1" to enable the Live Demo debug panel overlay
+# Also activated by ?debug=1 in the URL
+NEXT_PUBLIC_LIVE_DEBUG=
```

---

## File Summary

| File | Action | Reason |
|---|---|---|
| `src/lib/liveDebug.ts` | NEW | Ring buffer store + `useSyncExternalStore` hook |
| `src/components/sections/LiveDebugPanel.tsx` | NEW | Debug panel UI (toggle + fixed panel) |
| `src/components/sections/LiveDemoPanel.tsx` | MODIFY | Instrument classify loop; mount `<LiveDebugPanel>` |
| `frontend/.env.local.example` | MODIFY | Document `NEXT_PUBLIC_LIVE_DEBUG` |
| `src/app/api/classify/route.ts` | NO CHANGE | Server-timing skipped per decision |

---

## Verification Plan

### Automated

```powershell
cd frontend
npm.cmd run build   # must exit 0, no TS errors
```

### Manual

1. Start both servers: `.\dev.ps1`
2. Open `http://localhost:3000/?debug=1`
3. Enable Live Demo → confirm 🐛 toggle button appears bottom-left of camera
4. Click toggle → debug panel opens at right side
5. Wait for frames to populate — verify rows appear every ~500ms with:
   - `source` = "bbox-crop" when YOLO box present, "full-frame" otherwise
   - `KB` matches approximate blob size
   - `total ms` ≈ encode + network latency
   - `label · confidence%` matches what displays in the result panel
   - `held` until 2 consecutive same-class, then `shown` on commit
6. Open `http://localhost:3000/` (no ?debug=1) → 🐛 button must NOT appear
7. Click **Export JSON** → downloads entries without thumbnail field
8. Click **Clear** → table empties

> [!IMPORTANT]
> The existing classify interval, stability buffer behaviour, and manual-classify
> flow (non-Live-Demo usage) must remain 100% unchanged.

---

## Open Questions

> [!NOTE]
> All design decisions have been confirmed. There are no open questions.
> Awaiting user approval to begin implementation.
