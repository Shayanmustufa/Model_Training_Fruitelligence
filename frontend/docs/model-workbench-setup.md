# Model workbench: dataset delivery and candidate models

Phase 2 delivers labelled originals from the FYP administrator portal to a
local machine through temporary Neon Postgres storage. Phase 3 adds a separate
candidate receiver and classifier. Neither process trains models. The existing
public inference routes are unchanged.

## Local setup

The recorded development branch already has migration `0007_workbench_staging`
and reviewed grants for its four new tables. On another development checkout,
configure the existing development database variables, then run from `frontend`:

```powershell
npm.cmd run db:migrate
npm.cmd run db:permissions
npm.cmd run db:check
npm.cmd run workbench:connector-setup
```

Connector setup checks the recorded development environment and a loopback
`BETTER_AUTH_URL`. It creates the ignored
`backend/model_workbench/.connector.local.json` containing `appUrl` and a random
`token`, then appends only its SHA-256 verifier as
`WORKBENCH_CONNECTOR_TOKEN_HASH` to the ignored frontend environment file.
It reuses matching configuration and refuses silent credential rotation.
Keep the raw token private; do not paste it into the browser or a URL.

Restart the FYP website to load configuration. From the repository root:

```powershell
.\dev.ps1 -Frontend frontend
python backend/model_workbench/connector.py
```

The connector runs in the foreground; Ctrl+C stops it. It is separate from the
managed frontend/backend launcher, so `stop-dev.ps1` does not stop it. For one
poll/download attempt use `python backend/model_workbench/connector.py --once`.
The connector requires Python standard-library modules only. It is configured
locally but is not installed as an automatic background service.

In `/admin`, open Model workbench, add named varieties and images, then press
Retrain. Every variety needs at least one photograph. Upload can be paused and
resumed against the same saved draft revision. Keep the website reachable until
upload completes. A queued submission can be downloaded after the browser closes.
When the full upload is verified and queued in Neon, its revision starts a
45-minute estimated-readiness countdown. The countdown continues if the connector
is offline; it is an estimate, not confirmation that external training has run.

## Connector configuration and local files

`--config FILE` selects a dedicated JSON configuration. Environment overrides:

| Connector setting | Purpose |
| --- | --- |
| `WORKBENCH_APP_URL` | FYP origin; HTTPS required except loopback HTTP. |
| `WORKBENCH_CONNECTOR_TOKEN` | Raw connector credential; never a database password. |
| `WORKBENCH_DATA_DIR` | Local dataset root; defaults to `backend/.workbench-runtime`. |

On another machine, configure that machine to reach the website; `localhost`
always refers to the machine running the connector. Remote hosting and production
credentials/migration remain a separate release step. The connector refuses HTTP
redirects so credentials cannot be forwarded to another origin.

Downloaded files first enter a temporary directory, then move atomically into
`ready/<submission UUID>`. Each completed directory contains `manifest.json`,
`receipt.json`, and images under class UUID/image UUID paths. Read class names
and ordering from the manifest. Original image bytes are preserved. Do not treat
a partial directory as a dataset. The connector resumes verified chunks and
retries pending receipts after restart; it receives no database credentials.

## Limits, timers, and cleanup

| Limit | Default |
| --- | --- |
| Draft | 200 MiB, 50 varieties, 500 images |
| Image | 10 MiB; JPEG/PNG/WebP; 64–8,192 pixels per side; at most 25 million pixels |
| Binary request/chunk | 1 MiB |
| All active payload reservations | `WORKBENCH_STAGING_MAX_BYTES=500000000` |
| Database-size admission guard | `WORKBENCH_DATABASE_MAX_BYTES=850000000` |

The last two settings are website-only. Neon space is shared with other app data
and branches. Admission checks reserve bytes atomically and check database size;
monitor provider storage and transfer usage as well. A deletion may not immediately
lower provider-reported usage. Server validation checks hashes, byte lengths,
formats, dimensions, and full image decoding before the dataset can be claimed.

The server records an estimated-ready timestamp 45 minutes after the complete
submission is queued. A later verified connector receipt records the download but
does not restart that timer. The UI uses server-issued timestamps across refresh
and corrects browser clock skew. Elapsing the estimate does not assert successful
training or model readiness; training and candidate validation remain separate.

Unreceived uploads expire after seven days. A five-minute renewable lease protects
an active download from cleanup. Received payloads become eligible for deletion
after 24 hours. The existing authenticated `/api/cron/retention` endpoint now
cleans these payloads as well as existing visitor retention. A deployed daily
cron runs cleanup on its next invocation; local development needs an explicit
authorized invocation or scheduled caller. No new local scheduler is installed.
Small job/receipt metadata remains. Cancellation deletes cloud payloads after
confirmation; an active download must finish or its lease expire before cancellation.
Local browser drafts and already
delivered local files are not erased by cloud cleanup.

For connector credential rotation, replace the local raw token and website
SHA-256 verifier together, then restart both processes. The old raw credential
is rejected once the website loads the new verifier. Changing the website-only
`WORKBENCH_CONNECTOR_ID` (default `local-fyp`) also makes old leases unusable;
allow their five-minute expiry before the replacement connector reclaims them.

## Candidate receiver and Model demo

The Phase 1/2 prerequisite review found no need to redesign draft storage or
dataset delivery. Phase 3 adds an owner-authorized reader for the immutable
received manifest. It accepts only submissions still marked `received`, including
those whose cloud image bytes have already been purged. Cancellation prevents
further candidate operations through the website. Dataset delivery states and
the 45-minute estimate remain independent of candidate validation/readiness.

From `frontend`, run `npm.cmd run workbench:candidate-setup` once. This development
setup creates a **separate** candidate service credential, shared only between
the ignored frontend environment and ignored
`backend/model_workbench/.candidate.local.json`. It refuses silent credential
rotation. Restart the FYP website after setup. Never print or commit either file.

From the repository root, start the candidate service in a separate terminal:

```powershell
python -m uvicorn backend.model_workbench.candidate_service:app --host 127.0.0.1 --port 8001 --workers 1
```

This is an independent foreground service. Stop it with Ctrl+C; it is not managed
by `dev.ps1` or `stop-dev.ps1`. The regular public backend stays on port 8000.
Use one candidate worker: activation and the resident model cache are serialized
within that process. Existing Python inference dependencies are reused.

| Setting | Where / purpose |
| --- | --- |
| `WORKBENCH_CANDIDATE_URL` | Website only; fixed server-configured receiver origin, default setup `http://127.0.0.1:8001`. |
| `WORKBENCH_CANDIDATE_TOKEN` | Website and candidate process only; separate raw bearer credential. The candidate process can read its local ignored configuration instead. |
| `WORKBENCH_CANDIDATE_DIR` | Candidate process only; local candidate storage override. |

The website makes same-origin, admin-authorized requests and forwards them with
service authentication. The receiver independently authenticates every endpoint;
the browser never receives the token. Receiver URLs cannot come from browser
input, redirects are refused, and remote origins require HTTPS. **Initial delivery
is local:** a hosted Next.js server cannot reach the PC through its own localhost.
The outbound dataset connector does not carry weights or serve inference. A
hosted installation needs a separately configured, securely reachable candidate
origin and credentials; this increment does not install a tunnel or deploy one.

Open Model workbench → Model demo and select a received submission. Import its
metadata JSON and matching Safetensors file inside the website. See the
[artifact contract](model-workbench-artifact.md) for exact fields and export
requirements. Weights travel in 1 MiB chunks directly to the local receiver,
with a 64 MiB ceiling for MobileViT-S or 128 MiB for EfficientNetV2-S. They do
not consume Neon dataset staging space. EfficientNet uses the coordinated
pipeline's shared preprocessing helper; apply that increment as well.
Model IDs identify immutable versions and must not be reused for different
artifacts. The UI reports upload and validation separately from dataset delivery.

After validation, test a date photograph using image upload or camera capture.
The demo shows the candidate version, linked revision, predicted name, confidence
and ordered probabilities. It has no date/non-date gate, questionnaire, nutrition
lookup or public-history collection. Supply date photographs belonging to the
submitted classes. Draft edits do not alter the model's labels. An invalid import
keeps the prior valid candidate available; an expired administrator session must
be renewed before continuing website operations.

Candidate files default to `backend/.workbench-runtime/candidates`, outside Git.
Use trusted local storage; original datasets and candidate artifacts have separate
lifecycles. The service bounds candidate storage and removes abandoned staged
imports after 24 hours when admitting another import. Active models persist
across restarts and are validated before reuse. Keep disk space and RAM available
for both the public service and candidate process. Only one candidate model is
cached at a time; switching submissions can require reloading weights.

An actual externally retrained artifact is still required to validate the real
training handoff and assess accuracy. Random-weight fixtures establish transport,
label mapping, model compatibility and inference wiring only.

## Verification

From `frontend`: `npm.cmd run test:workbench-service`,
`npm.cmd run test:workbench-http`, `npm.cmd run test:workbench-candidate-http`,
`npm.cmd run test:workbench-candidate-ui`, `npm.cmd run i18n:check`,
and `npm.cmd run build`.
From the repository root:
`python -m unittest discover -s backend/model_workbench -p test_connector.py`
and `python -m unittest backend.model_workbench.test_candidate_receiver`.
The candidate browser harness uses the real React component, translations and
application CSS with mocked transport; the receiver tests use real model
constructors, safe weights and HTTP requests. Neither asserts trained accuracy.

`npm.cmd run test:workbench-live` additionally requires the local FYP website,
recorded Neon development credentials, and provisioned connector configuration.
It creates and removes a fictional administrator and dataset. Stop any continuous
connector first and finish existing queued development transfers; the runner
refuses to claim unrelated queued jobs. It validates the real website, Neon, and
Python handoff without giving database credentials to the connector.
