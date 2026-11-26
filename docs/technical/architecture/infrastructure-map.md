# Infrastructure and API map

The overview and workbench maps were generated with Archify from parent
repository commit `1f1da9b` on 2026-11-21. They predate the 2026-11-26
split into separate FYP, pitching, and date exhibition projects. The November 8
maps below remain historical detail for the earlier runtime snapshot.

## November 21 diagrams

| Map | Contents |
| --- | --- |
| [Current application architecture](../../../.archify/architecture-current-20261121/overview/overview.html) | FYP accounts, scans and admin portal; Neon; shared public FastAPI; independent pitching app; separate candidate receiver. |
| [Latest model workbench flow](../../../.archify/architecture-current-20261121/workbench/workbench.html) | Dataset staging and connector receipt, reviewed local preparation, candidate publication, and cross-device delivery/training status. |

The workbench map shows the implemented per-submission candidate activation.
One globally active classifier is proposed in the shared Model demo plan, not
implemented. The 45-minute readiness deadline is an estimate, not a training
completion signal. Candidate training runs externally.

## Historical interactive maps (2026-11-08)

| Map | Contents |
| --- | --- |
| [System overview](../../../.archify/architecture-infrastructure-20261108-164246/overview/overview.html) | Both browsers, both Next.js servers, shared FastAPI, browser inference, model files, and storage ownership. |
| [Academic FYP APIs](../../../.archify/architecture-infrastructure-20261108-164246/fyp-api/fyp-api.html) | Every FYP route, upstream method/path, newsletter writes, and optional webhook. |
| [Pitching frontend APIs](../../../.archify/architecture-infrastructure-20261108-164246/pitching-api/pitching-api.html) | Every pitching route, bounded inference proxies, disabled profile saving, and backend-owned newsletter persistence. |
| [Backend and model pipelines](../../../.archify/architecture-infrastructure-20261108-164246/backend/backend.html) | Date and fruit gates/classifiers, validation, rejection paths, model loading, supporting APIs, and documentation endpoints. |

Each HTML file is standalone and includes source references, themes, motion, and
export controls. Use its zoom and focus controls to explore individual routes.
The historical maps describe their November 8 source snapshot and should not be
used as a current account, database, or workbench inventory. These are
source-backed runtime maps, not a live infrastructure monitor.

## Local runtime and configured hosting

`frontend/` is the academic FYP application. `frontend-local/` is the independently
versioned pitching application. Both Next.js servers use the server-only
`CLASSIFY_API_URL` setting to reach `backend/api_server/`.

Root `dev.ps1` selects one frontend at a time, defaulting to pitching; each
frontend defaults to port 3000 and the backend to 8000. Ports are configurable.
The diagrams show both alternatives together to explain the architecture; this
does not imply the root launcher starts both on the same port.

The pitching repository includes Vercel build configuration; the backend includes
Render service configuration. Hosting accounts, public URLs, and live deployment
state were not inspected. No environment-secret values are included.

## API catalogue

All `/api/...` paths below are relative to the selected Next.js application.
Backend paths are relative to `CLASSIFY_API_URL`. There are 21 method/path
entries across the two frontend applications and the shared backend, including
FastAPI's four default documentation/schema/helper endpoints.

### Academic FYP frontend

| Method | Path | Upstream / actual behavior |
| --- | --- | --- |
| POST | `/api/classify` | POST `/classify`; multipart `image`, prediction JSON, forwarded `Server-Timing`. |
| GET | `/api/keepalive` | GET `/health`, 10s timeout; frontend HTTP 200 also represents degraded/offline backend states. |
| GET | `/api/profile` | GET `/profile`; route remains callable, although profile-loading code in the FYP UI is disabled. |
| POST | `/api/profile` | Local HTTP 200 acknowledgement: `Persistence disabled`; no upstream POST. |
| POST | `/api/subscribe` | Writes `frontend/data/subscribers.json` and `.txt`; optional Sheets webhook, then best-effort POST `/subscribe`. |

FYP has no `/api/classify/fruits` route. Health-profile answers are kept in React
memory; its localStorage and network persistence code is commented out.

### Pitching frontend

| Method | Path | Upstream / actual behavior |
| --- | --- | --- |
| POST | `/api/classify` | POST `/classify` through the shared bounded proxy. |
| POST | `/api/classify/fruits` | POST `/classify/fruits`; fruit identity and separate quality probabilities. |
| GET | `/api/keepalive` | GET `/health`, 10s timeout; invalid hosted configuration returns HTTP 503. |
| GET | `/api/profile` | Compatibility GET `/profile` proxy; backend currently returns `exists:false`. |
| POST | `/api/profile` | Local HTTP 200 acknowledgement: `Persistence disabled`; no upstream POST. |
| POST | `/api/subscribe` | Required POST `/subscribe` acknowledgement, 15s timeout; no local frontend subscriber-file writes or direct webhook. |

Pitching health-profile answers use versioned browser localStorage under
`fruitelligence_health_profile`; the questionnaire does not rely on server profile
storage. Hosted configuration requires a valid non-loopback backend URL.

### Shared FastAPI backend

| Method | Path | Actual behavior |
| --- | --- | --- |
| POST | `/classify` | Date verification gate, then eight-variety classification; rejected images return `is_date:false`. |
| POST | `/classify/fruits` | Fruit verification gate, then joint fruit/quality classification; rejected images return `is_fruit:false`. |
| GET | `/health` | Status, model readiness, active gate kinds, and class lists. |
| GET | `/profile` | Returns `exists:false`; persisted loading is disabled. |
| POST | `/profile` | Validates questionnaire JSON; returns `status:persistence_disabled`; does not save it. |
| POST | `/subscribe` | Validates/lowercases email, deduplicates, writes backend subscriber JSON/text files, optionally calls Sheets. |
| GET | `/docs` | FastAPI default Swagger UI. |
| GET | `/redoc` | FastAPI default ReDoc interface. |
| GET | `/openapi.json` | FastAPI default OpenAPI schema. |
| GET | `/docs/oauth2-redirect` | FastAPI default Swagger OAuth redirect helper; does not establish an application login system. |

FastAPI middleware also handles configured CORS preflight behavior. It is not an
additional application-specific API. Framework internals and generated asset
chunk URLs are not enumerated as business endpoints.

## Model execution and other I/O

- Both browsers serve their own `GET /models/date-detector.onnx` and `/ort/`
  runtime assets. Date detection runs locally through `onnxruntime-web` WASM.
  The hook first probes the model with `HEAD`. Live detection is dates-only.
- Manual images normally become 224-by-224 JPEGs using a worker or canvas before
  multipart upload. The backend performs EXIF correction and model-specific
  preprocessing; both backend image routes enforce a 2 MiB image limit.
- The pitching proxy additionally bounds image bytes at 4 MiB and total request
  bytes at 4,400,000, with a 55s upstream timeout. This does not increase the
  backend's 2 MiB limit.
- Dates use the ONNX MobileNetV4 gate with a configured/calibrated threshold,
  followed by PyTorch MobileViT-S. The eight classes are Ajwa, Amber, Kalmi,
  Mabroom, Mazafati, Rabbi, Sagai, and Zahedi.
- Fruits use the PyTorch EfficientNet-B0 gate, followed by ONNX EfficientNetV2-B0
  joint classification. Apple, Banana, and Guava each have A_grade, B_grade,
  and Rotten outputs. Rotten is not Grade C.
- Model files load once during FastAPI lifespan on CPU. Optional Google Drive
  IDs provide date-checkpoint/date-gate download fallbacks. The fruit quality
  artifact is resolved locally.
- Subscriber handlers may POST to the configured `GOOGLE_SHEET_WEBHOOK_URL`.
  This is an optional HTTP integration, not evidence of a configured or deployed
  database. FYP and backend can each invoke it independently.
- Pitching `/ecosystem`, `/showcase`, and `/styleguide` are UI pages. Showcase
  inventory, notifications, farmer assistance, and voice conversations use sample
  data/scripted interactions. No real chatbot, speech, messaging, or IoT API is
  asserted by these maps.
- `research/` and `archive/` are outside the active application request path.

## Source provenance

The project contains two independent Git repositories and uncommitted cleanup
changes. A small isolated evidence snapshot stores the exact current runtime
source used by Archify, with its own local evidence commit. It is not either
project's upstream HEAD; both original histories and staging areas remain
unchanged. The current launcher changes and the relocated FYP translation-check
command are included in that source context.

[Source provenance](../../../.archify/architecture-infrastructure-20261108-164246/source-provenance.json)
records original repository identities, revisions, and source SHA-256 values.
The reserved `.invalid` snapshot address is an offline fixture identity; source
links are local-only and no repository was published. The evidence snapshot
contains no secret environment values, subscriber records, or model weights.

The [directory guide](../../INDEX.md) describes where the underlying files live.
