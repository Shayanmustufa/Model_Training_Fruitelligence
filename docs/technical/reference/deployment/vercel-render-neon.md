# Deploy Fruitelligence FYP: Vercel + Render + Neon

This is the current setup guide for the combined NIC showcase, dates/fruits demo,
public username accounts and private pattern-based administration. Older phase
deployment notes are historical evidence and may describe retired auth flows.

## 1. Choose one release branch

The updated application baseline is `c9a4787` on
`Shayanmustufa/Model_Training_Fruitelligence`, branch `final_v4_fyp`.
The release destination is `decryptedsoul/FYP_Fruitelligence`, branch `main`,
including this baseline and the deployment configuration changes.
Point BOTH hosting services to that same repository and branch. The training
repository's `main` branch is a different project snapshot.

| Component | Directory | Responsibility |
| --- | --- | --- |
| Vercel Next.js | `frontend` | Website, auth, admin, collection, Neon queries, API proxy |
| Render Python | `backend` | Date/fruit gates and classifiers |
| Neon PostgreSQL | Existing FYP database | Accounts, consent, scans, admin records |

The browser calls the Vercel `/api/*` routes; those routes call Render and Neon
server-side. Do not expose database credentials with `NEXT_PUBLIC_` variables.
Render does not need Neon credentials. Custom frontend domains need no backend
CORS change because classification uses the Next.js proxy.

## 2. Prepare Neon

Reuse the existing database if it already contains the FYP schema. Take a Neon
branch/backup before applying migrations to existing data. Do not run fictional
development seeds against production. Preview deployments should use a separate
development Neon branch and separate auth secrets.

`frontend/neon.project.json` records the new `Fruitelligence DB` project
(`round-bonus-75735588`), `neondb` database, owner `neondb_owner`, and separate
production/development endpoints. The old `agrovisoon-fyp` project is untouched.
Use connection URLs from this new project; do not substitute old-project URLs.
Production has all 16 application migrations (including geofencing preview
storage in 0015) and the PostGIS spatial companion. The production `fyp_runtime` password was rotated to a 64-character
random secret, restricted grants were applied, and `db-check --production`
passed. Its pooled URL is stored only in the ignored local operator file
`frontend/.env.production.local`; move it to Vercel Production `DATABASE_URL`
through the provider's secret settings. The Neon CLI may still display its
previous generated password; do not use that stale URL or commit the local file.
Keep `OPERATIONS_LIVE=0` until real site assignments and rules are ready.
The final-v4 public geofencing preview is enabled separately with
`GEOFENCING_PUBLIC_PREVIEW=1` on Vercel Production. Its synthetic workspace is
browser-local: visitors do not share demo state, it never writes the real farm
database, and its practice trace links work only in the creating browser.
No public QR is issued. `OPERATIONS_PREVIEW` and `GEOFENCING_PREVIEW_STORAGE`
remain unset on Vercel; the development Neon branch can receive migration 0015
separately when shared development preview storage is needed.

On a trusted local operator shell, set these process environment values without
putting secrets in command history or source control (a password manager or
secure input is suitable):

- `APP_DATABASE_ENV=production`
- `PRODUCTION_DIRECT_DATABASE_URL`: direct production owner URL, with SSL.
- `PRODUCTION_DATABASE_URL`: same production database via its `-pooler` host,
  role `fyp_runtime`, with a URL-encoded random password of at least 32 characters.

From `frontend`, using Node.js 22 and npm:

```powershell
npm ci
node --import tsx scripts/test-deployment-guards.ts
node --import tsx scripts/db-preflight.ts --production
node --import tsx scripts/db-migrate.ts --production
node --import tsx scripts/db-permissions.ts --production
node --import tsx scripts/db-check.ts --production
```

The permission script creates `fyp_runtime` when absent. If it already exists,
use its existing password: the script does not rotate that role's password.
The migration script applies pending migrations; the grants script restricts
runtime access and should be reviewed before running on a database shared with
another application. It revokes public schema/table grants. Use a dedicated
Neon branch/database when another app depends on those grants.

To provision a NEW administrator, set process-only `ADMIN_EMAIL`, `ADMIN_NAME`,
and `ADMIN_PATTERN` (six to nine distinct dot numbers 1–9 joined with hyphens),
then run:

```powershell
node --import tsx scripts/admin-create.ts --production
```

Existing administrator records remain usable; do not recreate them. The script
rejects existing emails rather than promoting public users. Current public
accounts use username/password; administrators use email and a dot pattern.
SMTP, Google OAuth and application MFA are not required for this release.

## 3. Deploy the Render backend

Create a Web Service linked to the release repository/branch, or create a
Blueprint using the root `render.yaml`. For manual setup enter:

| Setting | Value |
| --- | --- |
| Name | `fruitelligence-fyp-api` (or another available name) |
| Runtime | Python 3 |
| Root Directory | `backend` |
| Build command | `python api_server/check_deployment.py && pip install -r api_server/requirements.txt` |
| Start command | `uvicorn main:app --app-dir api_server --host 0.0.0.0 --port $PORT --workers 1` |
| Health path | `/health` |
| Environment | `PYTHON_VERSION=3.11.11`, `MODEL_CACHE_DIR=/tmp/fruitelligence_models` |

Choose a region near Neon (the recorded database is US East). The Blueprint
starts on Free; it is not a memory-capacity guarantee. Multiple Torch/ONNX models
load together. If Render reports OOM or exit 137, choose an instance with enough
RAM after measuring startup use. Keep one worker to avoid duplicate model memory.
Free-service cold starts can exceed the frontend's 60-second function window;
use an always-on instance for a dependable exhibition/demo. Render may require
account/card verification before allowing creation; complete that yourself.

The build preflight checks date weights, date gate/config, fruit gate and fruit
quality ONNX. Git LFS model assets must be checked out as actual binaries. An
unresolved pointer now fails the build clearly. Do not deploy only `api_server`:
the sibling `Classifier`, `Gate` and `FruitModels` directories are required.
Do not replace trained preprocessing settings without checking training metadata.

After startup open `https://YOUR-SERVICE.onrender.com/health`. Require:
`status: ok`, `date_model_loaded: true`, `date_gate: onnx`,
`fruit_model_loaded: true`, `fruit_gate: pytorch`. A 200 response alone is not
proof that optional models loaded. `/docs` must list both `/classify` and
`/classify/fruits`. Save the service URL without a trailing slash.

Backend legacy `/profile` file storage is ephemeral on Render. The website's
consented records use Neon through Next.js; do not use legacy file endpoints
as durable production storage. The optional candidate-model workbench receiver
and outbound dataset connector are separate services, not started by this setup.
Their hosted credentials/storage/network configuration must be supplied separately
if you intend to use those admin operations; public model inference needs neither.

## 4. Deploy the Vercel frontend

Import the same release repository (or reconnect the existing demonstration-only
Vercel project to it), and configure:

- Framework: Next.js; Root Directory: `frontend`.
- Node.js: 22.x; install command: `npm ci`; build command: `npm run build`.
- Production Branch: `main` in `decryptedsoul/FYP_Fruitelligence`, containing
  `final_v4_fyp` (`c9a4787`) and these deployment changes.
- Keep `frontend/vercel.json`: its daily retention cron is part of the app.

Configure the following **Production** variables before deployment. A safe
template is `frontend/.env.production.example`.

| Variable | Value |
| --- | --- |
| `CLASSIFY_API_URL` | Render HTTPS service origin |
| `DATABASE_URL` | The restricted pooled `PRODUCTION_DATABASE_URL` from step 2 |
| `BETTER_AUTH_URL` | Exact canonical HTTPS frontend origin, no trailing slash |
| `BETTER_AUTH_SECRET` | Unique random secret of at least 32 characters |
| `CRON_SECRET` | Another independent long random secret |
| `ADMIN_RECOVERY_PATTERN` | Private six-to-nine-dot recovery pattern, different from primary |
| `BETTER_AUTH_ADDITIONAL_ORIGINS` | Optional comma-separated exact HTTPS aliases |
| `OPERATIONS_LIVE` | Start with `0`; set `1` only after the rollout below |

Do not add `DIRECT_DATABASE_URL` or `PRODUCTION_DIRECT_DATABASE_URL` to Vercel.
Do not copy the owner connection from Neon's default connection dialog as runtime.
Keep secrets stable across routine redeployments. Optional newsletter integration
uses `GOOGLE_SHEET_WEBHOOK_URL` on Vercel. No Google/SMTP credentials are needed
for login. Redeploy after environment changes. If the final domain changes,
update auth origins and redeploy again.

The reused `distilled11/demonstration-only` project is connected to
`decryptedsoul/FYP_Fruitelligence/main`, with `frontend` as root, `npm ci` and
`npm run build`. Its current canonical origin is
`https://fruitelligenceforpitch.vercel.app`; the default project domain is an
additional trusted origin. Production has the new pooled `DATABASE_URL`, auth,
cron and recovery secrets, and `OPERATIONS_LIVE=0`. Its pre-existing
`CLASSIFY_API_URL` is retained but its value could not be inspected via CLI.
Only one Vercel
project should run the retention cron against a given production database.

The FYP backend is now a separate Render service in the authorized workspace:
`https://fruitelligence-fyp-api.onrender.com`. It builds from the same
`decryptedsoul/FYP_Fruitelligence/main` commit as Vercel, with `backend` as
root and `/health` as its health check. Its first deploy reported both models
loaded and both gates active. Vercel Production `CLASSIFY_API_URL` points to
this service; the public `/api/keepalive` proxy confirmed the complete health
payload. The older portfolio classifier service remains unchanged.

## 5. Activate protected operations

Run the preflight before migration and stop on a migration history mismatch or
untracked tables. The normal migration runner includes migrations 0009-0015;
do not execute individual migration files by hand or reset existing history.
Reapply runtime permissions after migration, then run the database check.

The spatial companion is separate from Drizzle. It has been installed on both
new branches; run [spatial rehearsal](../../../neon-postgis-rehearsal.sql)
before enabling farm operations. Its source is
[spatial companion](../../../neon-postgis-install.sql). Never pass owner
credentials to the website or Render.

Provision actual sites and existing accounts from the trusted operator shell:
set `OPERATIONS_SITE_ID`, `OPERATIONS_SITE_NAME`, and `OPERATIONS_SITE_ROLES`
(a comma-separated selection of farmer, supervisor, warehouse, processor,
compliance, dispatch, auditor). Set exactly one of `OPERATIONS_ADMIN_EMAIL` or
`OPERATIONS_USERNAME`, then run from `frontend`:

```powershell
npm run operations:provision -- --production
```

Use real reviewed rule files with `operations:publish-rules` (validate first,
then `--production --apply`); do not publish synthetic fixture rules as real
clearance policy. See [operations handoff](../../../../reference/source-runbook.md)
for catalog imports, inventory handoff and rule replacement.

Once migrations, grants and site assignments are verified, set Vercel Production
`OPERATIONS_LIVE=1` and redeploy. Keep `OPERATIONS_PREVIEW` unset; the public
synthetic demo uses `GEOFENCING_PUBLIC_PREVIEW=1` and browser-local storage.
Provisioning variables and direct
database URLs are operator-only, not runtime parameters. Render requires no new
operations settings because this workflow runs in Next.js and Neon.

Verify `/operations` as assigned staff, `/admin/operations` as an assigned
administrator, and public package/consignment traces using issued real tokens.
Unassigned accounts must not gain site access. Print QR labels only after the
canonical HTTPS origin is final. Keep the existing daily retention cron unchanged.

## 6. Verify before sharing the deployment

1. Confirm Render health reports every model loaded, then classify a known date
   and fruit through the Vercel website. Check rejection with a non-fruit image.
2. Open `/`, `/showcase`, `/ecosystem`, and the live camera demo on a phone.
   Grant camera access over HTTPS. Uploads should be below 2 MB (fruit route limit).
3. Register a test username with consent, log in, save one manual scan, and confirm
   it in `/account`. A guest scan must still work without registering.
4. Sign in at `/admin/login` using the provisioned email/pattern; check records
   and that a guest cannot enter `/admin` or call its protected endpoints.
5. Verify Vercel lists the `/api/cron/retention` job and it is authorized using
   `CRON_SECRET`; never put the secret in a public URL.
6. Check deployment logs for connection failures without sharing credentials.

For 502/503 or timeouts, check Render startup/model health and service URL first.
For auth origin/cookie failures, check the exact canonical URL and additional
origins. For database errors, run the guarded local permission check and confirm
the runtime pooler URL/role. Never fix permission failures by deploying owner
credentials. Roll back code with the provider's previous deployment; database
rollback requires a separately reviewed migration or Neon restore.

## Provider references

- [Render web services](https://render.com/docs/web-services)
- [Render Python versions](https://render.com/docs/python-version)
- [Vercel function duration](https://vercel.com/docs/functions/configuring-functions/duration)
- [Neon pooling](https://neon.com/docs/connect/connection-pooling)
