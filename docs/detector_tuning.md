# Date fruit detector tuning

Edit `DATE_DETECTOR_SETTINGS` near the top of `frontend/src/components/sections/LiveDemoPanel.tsx`. These are starting values, not measured optimal settings. No backend changes are required.

| Setting | Start | Suggested tuning range | Effect |
| --- | --- | --- | --- |
| confidenceThreshold | 0.40 | 0.25-0.70 | Lower admits weaker predictions; higher reduces false detections. |
| minAreaFrac | 0.001 | 0.0005-0.01 | Minimum box area divided by displayed video area. |
| maxAreaFrac | 0.80 | 0.40-0.95 | Increase to accept close-ups. |
| minAspect | 0.25 | 0.15-0.60 | Minimum width / height; lower accepts taller fruits. |
| maxAspect | 4 | 2-6 | Maximum width / height; higher accepts wider fruits. |
| minStableFrames | 2 | 1-4 integers | Consecutive detected frames required before display. |
| lingerMs | 600 | 300-1000 | How long an existing box remains after detection is lost. |
| maxConsecutiveErrors | 3 | 1-5 integers | Failed inference frames before the detector stops and uses a mock overlay. A successful frame resets this count. |
| diagnostics | development only | true / false | Logs filter counts and selected box at most once per second. Ignored in production. |

## Automated verification

Run `npm run test:detector` from `frontend`. The harness runs the actual hook with mocked browser, React, and ONNX Runtime APIs, checking fruit shape filters, repeated-error fallback, error-count recovery, malformed outputs, initialization failures, and safe session release during cancellation. It does not verify camera quality or model accuracy.

## Manual validation

1. Run the frontend locally, allow camera access, and enable Live Demo. In browser developer tools, enable Debug/Verbose console messages to see `[useDateDetector] Filters`.
2. Use the same lighting and distance while testing upright, horizontal, distant, and close-up dates, then scenes without dates. Record accepted boxes, false detections, and flicker for each setting.
3. Change one setting at a time. With no confidence candidates, lower confidence gradually. If area or aspect rejection counts are high, relax that constraint. Raise confidence first when false detections increase.
4. Confirm inference time appears, boxes follow the fruit, disappear after the configured linger time, and recover when fruit returns. Switching Live Demo off and on must clear stale boxes and restart detection.
5. In developer tools, block `/models/date-detector.onnx` and reactivate Live Demo: expect the translated unavailable status and a steady dashed mock box. Unblock and reactivate: expect recovery.
6. For runtime failure testing, use a browser test harness or debugger to reject three consecutive `InferenceSession.run` calls. Expect one fallback transition, empty real boxes, cleared timing indicator, no further inference calls, and one session release after pending inference settles. Reject two calls, resolve one valid frame, then reject two: detection should stay active because success resets the failure count.
7. Confirm initialization/inference fallback messages, camera title, and default date chip in English, Urdu, and Arabic. Verify regular upload/classification with Live Demo off.
8. Run `npm run build` from `frontend`, then deploy and repeat camera checks on Vercel. Production intentionally emits no tuning diagnostics.

The detector still selects at most one box. The dashed fallback is a mock guide, not a model prediction. Non-finite predictions and unsupported output layouts are treated as inference failures rather than silently producing invalid boxes.
