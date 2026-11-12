> **Reference copy, 2026-11-08.** The [original in the independent pitching repository](../../../../frontend-local/docs/phase_6_live_detection_plan.md) is authoritative. Links are rebased for this catalogue; refresh explicitly when the original changes.

# Phase 6: Reuse the existing dates-only live detector

Status: implemented; awaiting review. Target: `frontend-local/`. Local verification and limits are recorded in the main implementation plan's **Phase 6 delivery - 18 October 2026** section. Physical-camera and hosted-deployment checks remain separate acceptance checks.

Health-profile follow-up: Start Live Detection now opens the existing questionnaire when no browser-saved profile exists. A successful save closes it and starts live detection; dismissal cancels entry. This supersedes the earlier optional-profile instruction below without changing the detector or backend.

### Live capture transport alignment - 18 October 2026

The user requested that the tested `frontend/` live capture and sending mechanism
be used in `frontend-local/`. This follow-up supersedes the instruction below to
resize live crops through `resizeForInference.ts`; manual upload and manual photo
classification continue to use that helper.

| Mechanism | `frontend/` | `frontend-local/` before this follow-up | Port decision |
| --- | --- | --- | --- |
| Camera input | Preferred/saved camera; ideal 1920x1080 stream | Same resolution and preference, with explicit readiness and cleanup callbacks | Keep local camera lifecycle |
| Detection | Browser YOLO, 640x640 model, stable target box | Same inference and settings, with explicit date class 0 and additional cancellation cleanup | Keep local detector |
| Crop | Map centered `object-fit: cover` display coordinates back to natural video pixels; add 10% padding and clamp | Same shared capture implementation | Already aligned |
| Live encoding | Crop-sized canvas; one JPEG encode at quality 0.85 | Same initial capture, then decode JPEG, create worker, stretch to 224x224, encode again at quality 0.95 | Send first crop JPEG directly, retaining its dimensions |
| Sending | Multipart `image` field named `frame.jpg` to `/api/classify` | Same endpoint and multipart contract | Keep local proxy's upload limits and response validation |
| Scheduling | Single encode/request owner; at least 500ms between captures; 10s client timeout | Same controller scheduling | Already aligned; retain local stricter response validation |
| Result acceptance | Immediate for confidence >=75 and margin >=20 points, otherwise two matching samples | Same | Already aligned |
| Detector failure | Mock overlay and full-scene fallback classification | Explicit unavailable state; no capture without a real target | Restore reference fallback display and full-frame classification |

The backend now receives the native padded crop and applies its own EXIF/RGB
processing, gate resize, and date-classifier resize once, just as for `frontend/`.
This removes a browser decode, worker startup/transfer, forced stretch, and second
JPEG encode from every live capture. It does not establish a measured latency or
accuracy improvement. Higher-resolution native crops may be larger than the old
224x224 upload: the client/proxy 4 MiB image boundary and 4,400,000-byte request
boundary remain, and the unchanged backend independently caps images at 2 MiB.
Oversized requests remain errors rather than triggering another encoding path.

Verification results for this follow-up are recorded in the main implementation
plan. Physical-camera and hosted latency checks remain device/deployment checks.

### Model alignment audit

The browser detector in `frontend-local/public/models/date-detector.onnx` is byte-for-byte identical to the detector in `frontend/`: 12,265,738 bytes with SHA-256 `373CD54421441266B0384B1B2ADDDA79F2491071DD3E7108A7B8D335BEDD551E`. Its verified contract is one `date` class, `images [1,3,640,640]` input, and `output0 [1,5,8400]` output. Both applications resolve `onnxruntime-web` 1.20.1; this standalone application pins that version exactly.

Manual and live date images use the same model chain: browser YOLO detection where applicable, same-origin `/api/classify`, the backend MobileNetV4 date-verification gate, and the backend MobileViT-S eight-variety classifier. The backend validates `mobilevit_s` architecture metadata and class ordering before loading a date checkpoint. Fruit mode remains a frontend-local extension using `/api/classify/fruits` with its EfficientNet-B0 gate and Apple/Banana/Guava classifier. The ResNet50 Fold-2 checkpoints under the parent workspace's `research/models/resnet50-archive` archive are inactive and are not referenced by either production date route.

Alignment verification: the detector/controller tests, English/Urdu/Arabic translation check, TypeScript, lint, backend MobileViT checkpoint-contract tests, and frontend-local production build passed. Lint reported seven existing warnings and no errors. Hosted backend checkpoint hashes and physical-camera operation remain separate deployment and hardware checks; the current backend `/health` response does not expose checkpoint hashes.

### Bounding-box display follow-up - 18 October 2026

#### Camera review correction - 18 October 2026

A physical-camera review showed dates in view while the panel displayed no
box and continued saying “Looking for a date.” The previous confirmation-only
display rule hid every detector candidate until the backend accepted a variety,
even though candidates were still cropped and sent to `/api/classify`. This
made a detector/verification disagreement look like a detector failure.

The panel now follows the reference frontend's display timing: once the
detector publishes a stable candidate, draw its real box immediately with the
generic localized date label. An accepted classification replaces that label
with the variety. A rejected or failed classification clears the variety and
retry state but leaves a currently detected candidate visible; target loss,
camera loss clears the real box. The reference fallback draws a dashed mock box
and classifies the full frame if detector initialization or inference fails;
that box does not represent a model detection. The ONNX model, filters, and
backend have not changed. A candidate box is a detector proposal, so
physical-camera review is still needed for false-positive placement.

The user reported boxes around the wrong objects and requested comparison with
`frontend/`. Both applications have the same detector artifact (SHA-256
`373CD54421441266B0384B1B2ADDDA79F2491071DD3E7108A7B8D335BEDD551E`), letterbox
preprocessing, YOLO decoding, centered `object-fit: cover` coordinate mapping,
confidence/shape filters, stable-frame count, and linger interval. Copying the
renderer cannot improve that model's precision.

The local panel differed in its inline chip renderer and delayed React-effect
label updates. Port the sibling's separate `drawChip`, solid-box drawing, and
synchronous label override map updates; retain localized labels and explicit
left-to-right canvas geometry so RTL text does not move image coordinates.

The first local implementation hid detector candidates until classification
accepted them. The camera review correction above supersedes that display
rule. The controller still clears a rejected variety, while the live panel
continues to draw the detector's candidate with a generic label. This matches
the sibling frontend and exposes detector proposals promptly. A candidate
does not prove that the backend will accept it as a date.

### Desktop sidebar presentation follow-up (existing delivery)

The Start Live Detection action is available from 1024px and opens the existing camera and detector in a fixed, full-height sidebar adapted from `frontend/`. The page occupies the remaining width beside a compact navigation rail, while live classification results remain in the classifier section. At smaller widths the normal classification layout remains available and live mode exits automatically. Stop, viewport changes, page hiding, and unmounting all use the same live-session cleanup path. The earlier modal presentation has been removed. This follow-up supersedes the original inline-presentation instructions below; the detector, controller, failure behavior, and cleanup requirements remain unchanged.

## Outcome and limits

Add Start/Stop live camera detection to the existing date classifier. Display the real detected date box, automatically classify that target through the existing `/api/classify` proxy, and show the returned variety using the current localized result and recommendation presentation.

This is a port of the working modules in `../frontend`, with small integration changes. Do not rebuild detection, crop geometry, classification scheduling, or camera selection. Do not modify `frontend/`, the backend, README, `/showcase`, or unrelated landing sections. Phase 5 quality grades, model training, new endpoints, fruit live detection, and a site-wide live-demo redesign are outside this phase.

## Reuse map

All paths below are relative to the application named in the column. Copy required source into this standalone repository; do not import from sibling directories at runtime.

| Existing source in `frontend/` | Destination in `frontend-local/` | Reuse and necessary adaptation |
| --- | --- | --- |
| `src/hooks/useDateDetector.ts` | Same path | Keep letterboxing, YOLO decoding, display-coordinate mapping, filtering, stable-frame/linger behavior, sequential inference, and session release. Retain its failure signal for the reference fallback display. |
| `src/lib/liveClassification.ts` | Same path | Keep `LiveClassificationController`, `centeredCoverCrop`, `captureLiveFrame`, target continuity, confirmation, cancellation, and stale-response handling. Supply the local request/capture adapters described below. |
| `src/components/sections/LiveDemoPanel.tsx` | Same path | Keep camera/canvas composition, immediate candidate-box drawing, controller wiring, detector settings, and dashed fallback display. Adapt presentation to the local classifier sidebar. |
| `src/components/layout/LiveDemoLayout.tsx` | Same path, adapted | Reuse the result type and context/state needed by the panel and classifier. Scope the provider to the classifier and omit the fixed sidebar, global margins, and automatic exit below 1024 pixels. |
| `src/components/sections/CameraFeed.tsx` | Extend the existing local file | Bring across its forwarded video ref, `fullScreen` option, and camera-picker presentation. Preserve local translated errors, secure-context checks, guarded storage access, cancellation, and existing boxed capture behavior. Maintain one camera implementation. |
| Live-mode entry and result branches in `src/components/sections/AIClassifierDemo.tsx` | Adapt the local classifier component | Reuse the relevant interaction wiring only. Preserve local fruit/date switching, upload limits, resizing, localized failures, and result data. Do not copy the entire sibling classifier. |
| `public/models/date-detector.onnx` | Same path | Copy the existing 12,265,738-byte model. No new export, download service, or training. |
| `scripts/copy-ort.mjs` | Same path | Reuse the cross-platform asset copier. Add a required-asset check so missing runtime files fail preparation rather than silently producing a broken deployment. |
| `scripts/test-date-detector.cjs`, `scripts/test-live-classification.cjs` | Same paths | Reuse the existing focused harnesses and adjust expectations for the local upload limit and reference fallback behavior. |
| `messages/{en,ur,ar}.json`: `liveDemo`, relevant camera/classifier keys | Existing local locale catalogs | Copy reusable translations and add only missing Start/Stop/loading/error labels. Use existing local camera translations where already available. |

Keep the local `resizeForInference.ts`, worker, `uploadLimits.ts`, classification proxies, and recommendation rules. They already provide the needed deployment and inference boundaries.

## Implementation steps

### 1. Confirm the existing model and runtime contract

- Check the copied model's input/output metadata and exported class mapping. The hook labels boxes as dates but, without `dateClassIndex`, accepts the maximum score across classes. Confirm a single date class, or supply the verified date index for a multi-class export; do not guess an index or equate the display label with proof of model scope.
- Start with the sibling's existing detector settings: confidence `0.40`, area fraction `0.001–0.80`, aspect ratio `0.25–4`, two stable frames, 600 ms linger, and three consecutive errors before detector failure. No tuning project or performance redesign.
- The sibling lockfile resolves `onnxruntime-web` to `1.20.1`. Use that same resolved version and generate a local lockfile update without changing unrelated dependency versions.
- Add the copied ORT preparation script to installation/build preparation. Serve the matching runtime files from local `/ort/`, and retain single-thread WASM execution. Do not add a CDN, Python runtime, WebGPU path, or cross-origin-isolation setup.
- Keep generated `/public/ort/` assets out of Git if install/build regenerates them; commit the model and copier. A clean standalone build must produce every runtime asset actually requested by this ORT version.

### 2. Port the reusable inference modules

- Copy the hook, classification controller, live panel, and minimal context/provider before integrating them into the classifier.
- Preserve the sibling controller's sequential ownership of encoding and requests, crop padding, IoU-based target invalidation, and classification confirmation. Reuse its existing settings initially rather than inventing another scheduler.
- At the capture adapter, use `captureLiveFrame` to crop the real target, then pass that crop through the existing local image-resizing helper before upload. Enforce the existing image-size limit. Do not replace the established resizing algorithm or weaken the Vercel proxy limits.
- Submit the `image` multipart field to `/api/classify` with the controller's abort signal. Reuse the existing response contract and `Server-Timing`; do not call the backend directly from the browser or use `/api/classify/fruits` in live mode.
- Missing model/runtime files or repeated detector failures show an error with Stop/retry controls and the reference's dashed fallback box. Full-frame fallback classification is active in that state.
- A healthy detector with no date target makes no classification requests. Solid boxes originate from model output and appear before classification. Non-date backend responses and malformed/failed requests clear the previous variety and show localized recovery guidance while a current detector candidate remains visible.

### 3. Integrate into the existing classifier area

- Add Start Live Detection when the Dates classifier is selected; Stop remains reachable while starting, running, or recovering. Fruit mode retains its current manual upload/capture flow.
- Render the adapted live panel within the classifier's existing layout: camera and results side by side where space permits, stacked on narrow screens. Do not port the sibling's global page compression or modify navbar/footer behavior.
- Starting live mode releases any manual camera instance before mounting the live camera. Switching classifier category, Stop, or leaving the page shuts down the live session. Do not allow two camera owners or simultaneous manual/live classification submissions.
- Keep live results separate from the existing manual result state. Display identity confidence as identity confidence; add no freshness or quality grade. Reuse the local result formatter and health recommendations when a profile exists.
- Describe the date classification step as MobileViT-S in visible progress text and translations. Do not retain historical ResNet50 architecture or accuracy claims.
- Keep the local questionnaire flow optional as it is today. The sibling's mandatory profile gate is not needed to detect dates and is not part of this port.
- Adapt the current stage's existing activity/status mechanism, only as necessary, so decorative animation does not compete with active detection. Do not add another animation system.
- Preserve theme tokens, keyboard focus, localized accessibility labels, language switching, and RTL controls. Canvas geometry follows the video image and must not be mirrored merely because the UI is RTL. Translate variety display labels through the existing adapter without changing canonical model values.

### 4. Complete lifecycle cleanup

- Reuse the hook's safe session release after pending inference settles and the controller's `stop()`/generation invalidation. Wire these to all local exit paths.
- Stop releases media tracks, aborts client classification requests, cancels scheduled work/listeners, clears boxes/results, and revokes any object URLs owned by the live session. Late asynchronous camera/model/request completions must not revive the stopped session.
- Camera changes invalidate the previous target/result before the new stream is used. Detection/classification must wait for usable video dimensions.
- On page hiding, stop the live session and require explicit Start after return. This avoids hidden-page requests and paused animation-frame loops retaining camera resources. Do not add an automatic background/reconnect service.
- Repeated Start/Stop must create one active stream, detector loop, and classification controller at most. Browser abort does not guarantee cancellation of backend inference already in progress.

## Verification and delivery

Use the copied detector/controller harnesses first. Extend them only for changed behavior; do not create a second detector test framework or copy unrelated sibling test suites.

Verify the following focused cases:

1. Real model and ORT assets load from this application's own URLs in a production build. Confirm date-only class selection against the existing export contract.
2. A real camera shows model boxes aligned with the date and updates the variety through `/api/classify`. No-box scenes send no classification requests; removal or replacement clears stale labels. Deterministic fixtures establish behavior, while real-camera smoke checks establish actual asset/hardware operation, not accuracy guarantees.
3. Camera permission denied, no camera, camera switching, missing model/WASM, repeated inference errors, backend rejection/failure/timeout, and non-JSON proxy errors produce clear localized states with usable Stop/retry behavior. Failure never becomes a simulated detection.
4. Stop during camera permission resolution, model initialization, encoding, and an in-flight request; repeated Start/Stop; route exit; category switching; and page hiding leave no stream, timer, stale result, or duplicate request owner.
5. Resized live uploads remain within existing limits. Manual upload, manual camera capture, fruit/date classification, questionnaire, and recommendations retain their behavior with live mode off.
6. Review English/Urdu/Arabic and RTL at 390/768/1440 pixels in both themes. Focus on the new controls, video/box alignment, panel overflow, and translated failures; do not repeat unrelated showcase verification.

Run from `frontend-local/`:

```powershell
npm run test:detector
npm run test:live-classification
npm run i18n:check
npx tsc --noEmit
npm run lint
npm run build
```

Check a clean standalone install/build for ORT asset generation, then perform the focused production-preview camera smoke check. Hosted asset/backend verification follows deployment if a hosted preview is available; document any hardware or hosting check that could not be performed rather than marking it passed.

Update the implementation plan, design notes, and the deployment guide's statement that continuous detection is pending. Record actual verification results and remaining limits. Commit as `feat(phase-6): reuse dates-only live detection`, then stop for review. Publishing or changing Vercel settings is a separate action unless requested.

## Completion criteria

Dates-only live detection and automatic variety classification operate in `frontend-local` using the existing sibling modules and backend proxy. All required code/model/runtime assets live inside this repository, failures are explicit, camera resources are released on exit, and manual classification remains usable. No Phase 5 work or unrelated page/backend changes are included.
