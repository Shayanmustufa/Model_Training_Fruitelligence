# Neon foundation — Phase 7

The approved follow-on work is numbered 7–11 after the existing six FYP phases:
7 foundation, 8 accounts/access, 9 collection/retention, 10 admin portal, 11 deployment.
Each phase requires a frontend build, a `feat(phase-N): ...` commit, and a review stop.
The older Supabase proposal is superseded by the user's approved Neon plan.

## Provisioned resources

- Project: `agrovisoon-fyp` (`withered-butterfly-18139331`).
- PostgreSQL 17, `aws-us-east-1`, matching the existing Vercel `iad1` region.
- Database: `agrovisoon_fyp`; migration owner: `agrovisoon_owner`.
- Production branch is empty. Phase 7 applies migrations and fictional seeds only to development.
- Branch IDs and direct endpoint hostnames are recorded in `../neon.project.json`; no credentials are tracked.
- Neon account defaults govern compute suspension; the account does not permit a custom interval.

## Local configuration

Keep current `.env.local` settings. Add server-only values from `.env.local.example`:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Pooled development connection as `fyp_runtime`, with a random password of at least 32 characters. |
| `DIRECT_DATABASE_URL` | Direct development connection as the migration owner. Never expose it to browser code or configure it as the application runtime credential. |
| `APP_DATABASE_ENV` | `development` for migration, seed, grant, and connection checks. |

The scripts validate endpoint, role, TLS, and database selection. Seed/migration/setup commands additionally compare the direct host to the independently recorded development host. They refuse production and distinct database/endpoint pairs. TLS is normalized to `verify-full`.

From `frontend/`:

```powershell
npm.cmd run db:auth-schema  # Regenerate Better Auth tables after reviewing auth config changes
npm.cmd run db:generate     # Generate versioned SQL; review the migration
npm.cmd run test:db         # In-memory PostgreSQL integrity tests; no cloud access
npm.cmd run db:migrate      # Apply reviewed migrations to recorded development only
npm.cmd run db:permissions  # Create/reuse and restrict development fyp_runtime
npm.cmd run db:check        # Verify cloud connection and exact runtime permissions
npm.cmd run db:seed         # Fictional development data only; safe to repeat
npm.cmd run build
```

All cloud credentials belong in ignored environment files. Database scripts suppress raw database errors because PostgreSQL/Drizzle error messages may contain query parameters. A failed command prints only the operation and SQLSTATE where available. Investigate configuration locally without sharing connection strings or raw errors containing personal data.

The runtime role is created through SQL, avoiding the elevated `neon_superuser` membership assigned to default Console/API roles. It cannot create objects, truncate tables, change administrator membership, alter/delete audit rows, or access migration metadata. Grants are explicit; future tables require a permissions review. A rerun does not rotate an existing role password.

`src/lib/db/index.ts` is server-only and initializes lazily. Vercel functions attach pool lifecycle management. The existing classifier, questionnaire and subscriber routes are not connected to the database until later phases. No Auth route or admin UI exists in Phase 7.

## Schema conventions

Explore the [interactive database schema diagrams](database-schema-diagrams.md)
for the complete schema, visitor records, and account/admin relationships.

Thirteen application tables (including four workbench staging tables) and six generated Better Auth tables are declared in `src/lib/db/`. Better Auth `1.7.18`, its Drizzle adapter, and its matching `auth` CLI are pinned. The schema-generation configuration is tooling only; it has no externally reachable handlers. Its first generation may report missing tables before creating them.

Application entity IDs are UUIDs. Auth IDs follow the library's text ID format. Application timestamps use `timestamptz`; the generated Auth schema retains the library's canonical timestamp types. Use UTC database sessions and convert only for display.

- A visitor is either a verified-account reference or a hashed guest token, never both. Guest hashes are lowercase SHA-256 hex strings. Creating visitor records requires consent in Phase 9.
- A nullable health enum preserves `yes`, `no`, `not_sure`, and unanswered separately. Recommendation booleans continue to be derived by existing semantics.
- A partial unique index permits one current consent per visitor/purpose. Renewals withdraw the previous grant transactionally. Consent enforcement belongs to server operations in Phases 8–9.
- Scans enforce same-owner visitor/session references, a unique request UUID, and percentage confidence bounds. Request conflicts must never return another visitor's data. Count from the same scan rows and filters used for details.
- Deleting a visitor cascades through profiles, visits, scans, and consents. Subscriber emails remain separate; audit targets have no cascading FK. Deleting an Auth user also removes their visitor data.
- `app_settings` is a true-only singleton seeded with login enforcement off. Runtime may read/update it, but cannot delete/recreate it. A missing/unavailable setting must fail closed in access enforcement.
- Visitor/scan tables do not store images, filenames, raw IP histories, browser fingerprints, medical recommendations, or arbitrary response blobs. The dedicated administrator workbench staging tables are the explicit image/filename exception described below.

## Workbench staging exception — 2026-11-13

Migration `0007_workbench_staging` adds submissions, images, binary chunks, and
pull leases. Only these four tables hold temporary admin dataset files and
immutable class manifests; existing visitor consent and scan retention remain
unchanged. Explicit restricted-runtime CRUD grants were reviewed and applied to
development, and `db:check` passed for all nineteen tables. Production was not
migrated. See [workbench operations](model-workbench-setup.md) for the 500 MB
payload budget, database-size guard, receipt-based estimate, and cleanup policy.

## Development fixtures

The seed creates two fictional guests, two visits/profiles/consents, three scans (two accepted and one unrecognized), and two `demo.example` subscribers. It creates no Auth users, administrator memberships, passwords, or active sessions. Repeating it leaves existing records and original timestamps intact. Do not copy development data or credentials into production.

## Phase 7 verification — 2026-11-08

Passed: clean/repeated PGlite migrations; answer/null preservation; guest/account XOR;
same-owner scan/session references; duplicate scan request rejection; confidence bounds;
current-consent uniqueness; cascading visitor and account erasure; independent subscribers/audit.
Neon development migrations and seeds each ran twice successfully. The restricted role,
explicit table grants, absent PUBLIC table grants, denied DDL/TRUNCATE, protected admin/audit
tables, and inaccessible migration metadata passed `db:check`. Targeted ESLint, TypeScript,
translation checks, existing live-profile/live-classification/detector tests, and production
build passed. The local native SWC binary failed to load; Next.js successfully used its
existing WASM fallback. No application route uses Neon yet.

## Current follow-on implementation

Phases 8?10 have existing auth, collection and administrator implementations.
The current Phase 8 replacement adds nullable username fields and a normalized
unique index to the existing auth user table without replacing any tables or
legacy accounts. See [basic accounts](./basic-accounts-plan.md), [setup](./phase-8-accounts.md),
and [current policy](./public-access.md). SMTP/OAuth/application MFA are excluded.
Production migration/release is separate; never copy development data there.

## Geofencing preview

The local preview defaults to `GEOFENCING_PREVIEW_STORAGE=file`. To switch to
Neon, configure the development `DATABASE_URL`, `DIRECT_DATABASE_URL` and
`APP_DATABASE_ENV=development` described above. In `frontend`, run
`npm.cmd run db:migrate` and `npm.cmd run db:permissions`, then set
`GEOFENCING_PREVIEW_STORAGE=neon` and restart the development services.

Open the preview on the machine with the local records first. If the Neon
workspace does not exist, initialization imports the snapshot in
`.dev-runtime/geofencing-v1.json`, including any issued trace tokens. A populated
Neon workspace takes precedence on subsequent boots. Switching back to file
mode reads the original local snapshot. The preview uses simulated roles and stays
limited to a development server on loopback.

Destination screening uses the European Commission active-substance identifiers,
the cited EU food-residue rules, and the December 2024 PAN International reported
restriction workbook. A PAN match triggers a preview review hold. Reported
pesticide-use and chemical-import restrictions cannot establish whether a food
shipment meets the destination's residue or import requirements. The country
picker covers ISO 3166-1 destinations. A missing registry entry is displayed
explicitly. To rebuild the PAN lookup, pass the reviewed workbook and the EU
active-substance NDJSON export to `scripts/import-geofencing-restrictions.py`.
