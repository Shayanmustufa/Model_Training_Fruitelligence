# Live Demo

The Live Demo turns the date classifier into a desktop camera experience: a fixed camera panel stays beside the site while date detections trigger automatic classification. The ordinary upload and capture flow remains available when the demo is off.

## Architecture and key files

| Part | Responsibility |
| --- | --- |
| [page.tsx](../../../frontend/src/app/page.tsx), [LiveDemoLayout.tsx](../../../frontend/src/components/layout/LiveDemoLayout.tsx) | Mount the right panel and share live state with the classifier on the left. The panel appears at `lg` width (1024 px); shrinking below that exits the demo. |
| [AIClassifierDemo.tsx](../../../frontend/src/components/sections/AIClassifierDemo.tsx), [HealthProfileModal.tsx](../../../frontend/src/components/sections/HealthProfileModal.tsx) | Offer the desktop toggle, require a saved health profile before entry, and show live variety, nutrition, and recommendations. |
| [CameraFeed.tsx](../../../frontend/src/components/sections/CameraFeed.tsx), [LiveDemoPanel.tsx](../../../frontend/src/components/sections/LiveDemoPanel.tsx) | Own the camera, detector overlay, exit control, and automatic request wiring. |
| [useDateDetector.ts](../../../frontend/src/hooks/useDateDetector.ts), [liveClassification.ts](../../../frontend/src/lib/liveClassification.ts) | Detect one date target and serialize image encoding, requests, response confirmation, and cancellation. |

The default launcher currently opens a separate, git-ignored [frontend-local](../../../frontend-local) review app. Its [live panel](../../../frontend-local/src/components/sections/LiveDemoPanel.tsx) uses the same detector and classification pattern with its own camera lifecycle and upload checks; the tracked `frontend/` files above are the versioned reference.

## API and data flow

1. The user starts the demo after completing the health profile. `LiveDemoLayout` mounts the camera panel; `CameraFeed` selects a camera through `getUserMedia` and exposes its video element to the detector.
2. Browser-side ONNX detection supplies a stable box. `captureLiveFrame` maps that displayed box back to natural video pixels, adds 10% padding, and encodes a JPEG. A healthy detector with no box sends no request. Detector failure uses a dashed mock guide and a full-frame capture.
3. The panel posts multipart `image` as `frame.jpg` to `POST /api/classify`; the Next.js [proxy](../../../frontend/src/app/api/classify/route.ts) forwards to backend [`POST /classify`](../../../backend/api_server/main.py). The backend's date gate and MobileViT-S classifier return `variety`, `confidence`, `all_probabilities`, `is_date`, and gate details. The proxy forwards `Server-Timing`.
4. The controller accepts a strong response immediately (at least 75% confidence and a 20-point lead) or waits for two matching responses. It clears stale results on target loss, a large box jump, rejection, timeout, fallback transition, or exit. The left classifier then renders the accepted variety and health guidance.

The proxy returns 400 for malformed or missing `image`, passes upstream errors through, and returns 503 when the backend is unreachable. The backend rejects empty, invalid, or over-2-MiB images with 400/413; an unavailable model returns 503.

## Configuration and dependencies

- `CLASSIFY_API_URL` points the server-side proxy at FastAPI; local default is `http://localhost:8000`.
- [LIVE_CLASSIFICATION_SETTINGS](../../../frontend/src/lib/liveClassification.ts) sets a 500 ms minimum capture interval, 10 s client timeout, crop padding, JPEG quality, target continuity, and confirmation rules. Slow requests do not overlap.
- [DATE_DETECTOR_SETTINGS](../../../frontend/src/components/sections/LiveDemoPanel.tsx) controls detector confidence, box shape, stability, and fallback. The browser uses `onnxruntime-web`; the backend uses FastAPI, ONNX Runtime, PyTorch, and `timm`.

## Journey

- **Problem and first approach:** The [frontend plan](../../fyp/plans/mom_1_1_frontend_plan.md) called for a reversible two-column camera view, initially describing a mock box and a 5 s classification cadence. Commit `90d15e4` built the layout; `1df82fe` fixed navbar overlap and `ace1c2b` raised the profile modal above the panel.
- **Working pipeline:** `151fd96` added browser detection; `bca3c9d` added automatic classification. `d11d057` stabilized date detection, and `ec44257` tuned shape filters and fallback. `eaf1a3a` detached the debug panel from normal operation.
- **Trade-offs and bugs fixed:** `582fb21` made health-profile setup a prerequisite for live entry. `2b4a8b3` replaced the earlier loop with one owner for JPEG encoding and requests, corrected `object-fit: cover` crop mapping, and invalidated responses from a replaced target. The faster 500 ms cadence favors responsiveness but increases request volume; no real-camera latency benchmark is established by the automated tests.

These journey points come from commit diffs and the local implementation plan. PR descriptions were unavailable during this review.
