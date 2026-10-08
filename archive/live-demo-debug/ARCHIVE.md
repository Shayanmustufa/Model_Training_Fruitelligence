Archived debug overlay and event store; outside the frontend build and application imports. The panel uses its local ./liveDebug store. Restoring it requires explicitly restoring classification instrumentation.

Integration: home page -> LiveDemoLayout -> LiveDemoPanel -> CameraFeed / useDateDetector -> /api/classify -> shared liveResult -> AIClassifierDemo.

Existing limitations observed (unchanged): cropBox does not reverse object-cover offsets; encoding occurs before the busy flag and can overlap or finish after exit; lost detections do not clear the last classification label. Browser testing with a camera and running inference backend remains necessary.
