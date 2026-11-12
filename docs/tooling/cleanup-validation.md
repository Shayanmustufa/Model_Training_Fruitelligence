# Directory cleanup validation — 2026-11-08

## Results

| Check | Result |
| --- | --- |
| Move inventory | 47 moves; 1,277 files; 540,565,954 bytes. Every file matched its original SHA-256 immediately after moving. |
| Protected files | 34 backend, environment, README, active-launcher, and browser-model files retain their original checksums. |
| Ignored material | Every previously ignored moved file remains ignored; all research model references are now explicitly ignored. |
| Document links | No new broken relative links. Nine existing stale links in the tool-owned historical Cursor RAM-reduction plan remain unchanged. |
| Pitching reference copies | Seven copies verified against source and reference SHA-256 metadata. |
| Git preservation | Both repository HEADs unchanged; no commits or staging. Pre-existing modifications and deleted skill files preserved. |
| Production builds | `npm run build` passed in both frontend directories. |
| FYP regression checks | Detector, live-profile gate, live classification, classification proxy, and translation checks passed. |
| Pitching regression checks | Detector, live classification, health-profile storage, and translation checks passed. |
| Launch scripts | Both root and pitching-repository start/stop scripts parse successfully. Active root scripts retain their original bytes. |
| Research configuration | Visualization repository, output, and local gate-configuration paths resolve to their intended locations. Existing outputs were not regenerated. |

## Shared-backend production smoke test

Both production applications were started sequentially against one temporary
FastAPI process, with isolated local ports and an explicit server-only
`CLASSIFY_API_URL`. The backend reported both models loaded, the ONNX date gate,
and the PyTorch fruit gate.

- Both homepages returned HTTP 200.
- Both date proxies returned the same prediction payload as the shared backend
  for the existing Ajwa image; the date timing header was forwarded.
- The pitching fruit proxy returned the same identity/quality payload as the
  shared backend for an existing artwork fixture.
- Both date proxies returned HTTP 400 for invalid image bytes.
- Both browser detector files were served byte-for-byte; the pitching runtime
  hero image was also unchanged.
- All temporary test process trees were stopped. Existing development processes
  and the root launcher's ownership records were not changed.

These checks establish connectivity and preserved behavior, not model accuracy
or physical-camera performance. The fruit fixture is generated apple artwork;
the existing model returned Guava. Neither model nor preprocessing was changed.

## Environment observations

The first builds inside the filesystem sandbox failed before compilation due
to native SWC cache ownership restrictions. Re-running the same builds outside
the sandbox passed without application or dependency changes. The FYP build
also reported an existing native Next SWC warning and completed using its WASM
fallback. There are no unresolved cleanup-related build or regression failures.

Detailed manifests, original document backups, build logs, checksum verification,
and smoke-test results are retained locally in `.dev-runtime/cleanup/`. See the
[migration record](directory-cleanup.md) and [directory guide](../INDEX.md).
