# Bounding Box Overlay

The Live Demo draws a box around a detected date in the camera feed and updates its label when a separate date-variety request succeeds. A box is evidence of detector output, not proof that the backend accepted the image as a date.

## Architecture and key files

| Part | Responsibility |
| --- | --- |
| [useDateDetector.ts](../../../frontend/src/hooks/useDateDetector.ts) | Load the browser ONNX model, decode detections, map coordinates, filter implausible shapes, and publish at most one stable box. |
| [research/models/date-detector-reference/date-detector.onnx](../../../frontend/public/models/date-detector.onnx), [copy-ort.mjs](../../../frontend/scripts/copy-ort.mjs) | Supply detector weights and the WebAssembly runtime assets under `/ort/`. |
| [LiveDemoPanel.tsx](../../../frontend/src/components/sections/LiveDemoPanel.tsx) | Draw solid green real boxes and label chips on a transparent canvas over `CameraFeed`; draw a dashed centered mock guide on detector failure. |
| [liveClassification.ts](../../../frontend/src/lib/liveClassification.ts) | Crop the boxed target for `/api/classify` and reject results that belong to an old target. |

The standalone app's [live panel](../../../frontend-local/src/components/sections/LiveDemoPanel.tsx) also forces left-origin canvas coordinates in RTL layouts and localizes the variety chip.

## API and data flow

The browser fetches `HEAD /models/date-detector.onnx`, then loads the model with `onnxruntime-web`; there is no detector server endpoint. `useDateDetector` accepts a video ref and settings and calls `onBoxes([])` or `onBoxes([box])`, where box coordinates are pixels in the displayed video element. The model receives a letterboxed, RGB, NCHW float tensor and emits candidate coordinates plus date scores. The hook undoes letterboxing and centered `object-fit: cover`, filters confidence/area/aspect, chooses the highest-scoring plausible box, and requires two stable frames before display. It keeps a lost box for up to 600 ms.

The canvas draws the box immediately. The separate date classifier later replaces the generic date chip with an accepted variety; rejection clears the variety label while a valid detector box can remain. If model loading fails or three consecutive inference frames fail, the canvas shows a dashed mock box. That fallback is a visual guide, not a detected object, and the classification controller uses a full frame.

## Configuration and dependencies

- [DATE_DETECTOR_SETTINGS](../../../frontend/src/components/sections/LiveDemoPanel.tsx): confidence `0.40`, area fraction `0.001`–`0.80`, aspect `0.25`–`4`, two stable frames, 600 ms linger, three consecutive errors. See [detector tuning](detector_tuning.md).
- `onnxruntime-web` runs single-threaded WASM. [frontend/package.json](../../../frontend/package.json) runs `copy-ort` after install and exposes `npm run test:detector`.
- The overlay needs camera permission, a usable video frame, and the model asset; no extra environment variable controls the detector.

## Journey

- **Initial approach:** `151fd96` introduced YOLO decoding, non-maximum suppression, multiple boxes, and a mock-box fallback. The planned mock-only overlay evolved into real browser detection.
- **Refinement and dead ends:** `d11d057` replaced the broad output handling with a YOLOv8-style decoder, selected one plausible target, and added stable-frame and linger rules. This traded multi-object display for a simpler single-target classification flow. `ec44257` widened shape filters and made fallback depend on consecutive errors, avoiding a permanent failure after isolated inference errors.
- **Bugs fixed:** `2b4a8b3` corrected crop mapping for a cover-scaled video, so the image sent to the backend matches the visible box. In the standalone review app, a physical-camera review found dates with no visible box because display waited for backend variety acceptance; the [19 October follow-up](../../../frontend-local/docs/nic_hyderabad_implementation_plan.md) restored immediate detector-box display and kept variety acceptance as a label update.

Commit diffs and the local review plan support this history. PR descriptions were unavailable during this review; physical-camera accuracy after the local correction has not been established here.
