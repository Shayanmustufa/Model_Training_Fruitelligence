# Final v4 setup and walkthrough

The Windows quick start is in the [README](../README.md). The workspace consists of
a Next.js frontend, Python inference API, and optional Neon database. The public
classifier and local geofencing preview can run with the models in this repository
and without an account.

## Manual launch

In one terminal, start from the repository root. On macOS or Linux, use:

```sh
python3.13 -m venv backend/api_server/.venv
backend/api_server/.venv/bin/python -m pip install -r backend/api_server/requirements.txt
cd backend/api_server
.venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

On Windows, use the equivalent venv executable
`backend\api_server\.venv\Scripts\python.exe` from the repository root. From
`backend\api_server`, the executable is `.\.venv\Scripts\python.exe`.

In a second terminal, change into `frontend/` and run `npm ci`. Copy
`.env.local.example` to `.env.local` if it does not already exist. Confirm that
`CLASSIFY_API_URL=http://127.0.0.1:8000` points to FastAPI and set
`OPERATIONS_PREVIEW=1` to see the local demo. Then run:

```sh
npm run dev -- --hostname 127.0.0.1 --port 3000
```

The Next.js proxy uses `CLASSIFY_API_URL` on the server. Set it to the actual
backend URL if you choose different ports. The demo routes require development
mode, a loopback hostname, and `OPERATIONS_PREVIEW=1`.

## Walk through a shipment

1. In the **Supervisor** role, open **Site map**. The seeded orchard already has a farm, a block and a warehouse. Use **Expand map**, select a location to inspect it, or draw your own farm and then a block inside it. The drawing panel shows area and boundary validation.
2. Switch to **Farmer**, choose an example farmer, and submit a cultivation report for a planting. Choose today's expected harvest date for an immediate rehearsal after approval. Select the planned active substances or confirm that you have none to report.
3. In **Supervisor → Notifications**, approve the report and assign the ready harvest. The selected farmer can enter harvested weight and update the treatments actually used. The supervisor can then receive the lot into inventory and send it to a mapped warehouse.
4. Switch to **Warehouse** and report the package count, net packed weight and lot label. The new notification lets the supervisor choose the destination and enter the consignee and carrier.
5. For a review-hold rehearsal, include chlorpyrifos and choose Germany. The dispatch form shows the matching EU regulation and reported restriction. An available demo route with no matching rule can be used to rehearse a successful dispatch.
6. After assigning a mapped warehouse, choose **Simulate movement** from the site map. Drag the marker across boundaries and save the path to the lot. After dispatch, open the shipment trace from **Inventory** to see the saved crossings in backward playback. Preview QR links use the local address and work on the computer running the preview.

## Regulatory reference data

The destination picker covers 249 countries and territories. The December 2024 PAN
snapshot contains 5,860 reported pesticide restrictions across 145 jurisdictions.
A reported restriction triggers a demo review hold. The app separately shows the
cited EU food-residue rules used by this preview. Food-import eligibility depends
on the destination, commodity, applicable law and residue evidence. The app
displays coverage gaps where registry entries are unavailable.

- [European Commission pesticide database](https://food.ec.europa.eu/plants/pesticides/eu-pesticides-database_en)
- [PAN International consolidated restriction list](https://pan-international.org/pan-international-consolidated-list-of-%20banned-pesticides/)
- [FAO guidance on maximum residue limits](https://www.fao.org/pesticide-registration-toolkit/information-sources/maximum-residue-limits/en/)

## Optional shared Neon storage

The default `GEOFENCING_PREVIEW_STORAGE=file` saves workflow records under
`.dev-runtime/geofencing-v1.json`. The database-backed mode uses the repository's
configured development Neon branch. Configure the pooled `DATABASE_URL` for
`fyp_runtime`, the owner-only `DIRECT_DATABASE_URL` for setup commands, and
`APP_DATABASE_ENV=development`. Keep these values in ignored local environment
files or your secret manager.

Run `npm run db:migrate` and `npm run db:permissions` from `frontend/`, then set
`GEOFENCING_PREVIEW_STORAGE=neon` and restart the frontend. On first initialization,
an empty database workspace imports the existing file snapshot and its trace
tokens. Open the preview first from the machine that holds the records you want to
import. See the [database guide](../frontend/docs/database-foundation.md) for
Neon branch metadata, credential requirements, and storage behavior.

The [account guide](../frontend/docs/public-access.md) covers public accounts and
administrator access. The role-switching preview uses simulated identities.
Protected operations, hosted accounts, and production migrations require their
own deployment configuration.

## Troubleshooting

- **Preview page returns 404.** Check `OPERATIONS_PREVIEW=1`, use `localhost` or `127.0.0.1`, and restart the frontend in development mode.
- **Classifier is unavailable.** Check the backend health URL and `.dev-runtime/backend.stderr.log`. Verify the model files are present and that the frontend points to the backend's port.
- **Map tiles are blank.** Check access to OpenStreetMap. Saved boundaries and drawing tools still use local geometry.
- **The launcher reports a missing npm.** Install Node.js, reopen your shell, and verify `npm.cmd --version` before launching.
