# Date Detector Model: YOLOv5 and YOLOv8 Workings

The detector locates a date fruit in live video so the app can draw a box and crop a target for classification. It does **not** predict one of the eight date varieties; backend MobileNetV4 verification and MobileViT-S classification handle that separate task.

## Architecture and key files

| Part | Responsibility |
| --- | --- |
| [research/models/date-detector-reference/date-detector.onnx](../../../frontend/public/models/date-detector.onnx) | Bundled browser detector. Its ONNX metadata identifies an Ultralytics 8.4.173 export, one class named `date`, input `images` `[1,3,640,640]`, and output `output0` `[1,5,8400]`. This metadata does not establish the training architecture or results. |
| [useDateDetector.ts](../../../frontend/src/hooks/useDateDetector.ts) | Preprocess frames, run ONNX inference in the browser, decode the current YOLOv8-style output, and publish one candidate box. |
| [LiveDemoPanel.tsx](../../../frontend/src/components/sections/LiveDemoPanel.tsx), [liveClassification.ts](../../../frontend/src/lib/liveClassification.ts) | Draw the box and send its crop to the date-classification API. |
| [test-date-detector.cjs](../../../frontend/scripts/test-date-detector.cjs), [detector_tuning.md](detector_tuning.md) | Exercise mocked model/error paths and record runtime tuning guidance. |

The standalone [frontend-local model](../../../frontend-local/public/models/date-detector.onnx) and hook use the same detector contract; its implementation plan records the two copies as byte-identical. `frontend-local/` is currently git-ignored.

## API and data flow

There is no public date-detection API. When Live Demo starts, the hook fetches `/models/date-detector.onnx` and creates a single-threaded `onnxruntime-web` WASM session. Each ready camera frame is letterboxed to model size, converted to normalized RGB NCHW float32, and passed to the model. The decoder reads center coordinates, width, height, and one date-class score from `[1,5,8400]`; it maps coordinates back through letterboxing and the display's `object-fit: cover`, filters implausible candidates, and publishes at most one box through `onBoxes`.

The separate live controller crops that box and calls `POST /api/classify` with multipart `image`; backend `POST /classify` verifies date versus non-date and classifies eight varieties. Detector errors activate a dashed mock guide and full-frame classification fallback. A healthy detector with no target does not upload an empty scene.

## Configuration and dependencies

- Detector settings live in `DATE_DETECTOR_SETTINGS` in [LiveDemoPanel.tsx](../../../frontend/src/components/sections/LiveDemoPanel.tsx): 0.40 score threshold, area/aspect bounds, two stable frames, 600 ms linger, and fallback after three consecutive inference errors.
- [package.json](../../../frontend/package.json) installs `onnxruntime-web`; `copy-ort` supplies WASM files under `/ort/`. The detector runs client-side, so `CLASSIFY_API_URL` affects downstream variety inference only.
- The ONNX export records no NMS operation (`nms: None`). The current hook selects one highest-confidence plausible candidate rather than doing multi-object NMS; it is designed for a single target.

## Journey

- **YOLOv5-era compatibility work:** The first browser hook in `151fd96` described a `[1,N,5]` format as “YOLOv5 / v8 small export” and included NMS for multiple boxes. This is decoder compatibility evidence only. The repository has no YOLOv5 checkpoint, training notebook, dataset split, evaluation table, or PR description from which to reconstruct a YOLOv5 experiment or compare its metrics with YOLOv8.
- **YOLOv8-style integration:** `c88734f` added the committed ONNX artifact and a date-only runtime pipeline. The present model's one-class `[1,5,8400]` output and Ultralytics exporter metadata were checked directly with ONNX Runtime. `d11d057` changed the decoder to the `4 + classes` layout without a separate objectness value, replaced multiple-box NMS with one plausible target, and added stability/linger behavior. These are runtime design decisions; the available metadata does not prove a particular training architecture was selected over YOLOv5.
- **Bugs fixed and remaining evidence:** `ec44257` relaxed size/shape filters and made isolated inference errors recoverable; `2b4a8b3` corrected crop coordinates for a cover-scaled video and prevented stale variety responses. A later standalone-app review corrected a box that was hidden until classification succeeded. Real-camera accuracy, YOLOv5-versus-YOLOv8 benchmark results, and training trade-offs cannot be stated from the available artifacts.

This document separates verified runtime behavior from missing training history. PR descriptions were unavailable during this review.
