# Model workbench: dataset delivery

Phase 2 delivers labelled originals from the FYP administrator portal to a
local machine through temporary Neon Postgres storage. It does not train a model
or load a candidate classifier. The existing public inference routes are unchanged.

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
If the connector is offline, the job remains queued with no countdown.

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

The server records verified receipt and an estimated-ready timestamp 45 minutes
later. The UI uses those timestamps across refresh and corrects browser clock
skew. Elapsing the estimate does not assert successful training or model readiness.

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

## Verification

From `frontend`: `npm.cmd run test:workbench-service`,
`npm.cmd run test:workbench-http`, and `npm.cmd run build`.
From the repository root:
`python -m unittest discover -s backend/model_workbench -p test_connector.py`.

`npm.cmd run test:workbench-live` additionally requires the local FYP website,
recorded Neon development credentials, and provisioned connector configuration.
It creates and removes a fictional administrator and dataset. Stop any continuous
connector first and finish existing queued development transfers; the runner
refuses to claim unrelated queued jobs. It validates the real website, Neon, and
Python handoff without giving database credentials to the connector.
