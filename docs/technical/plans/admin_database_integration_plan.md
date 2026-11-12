# Admin feature and database integration plan

Planning date: 13 October 2026. Status: proposed; no application changes or cloud provisioning performed.

## Objective and authorized scope

Add secure username/password admin access and a searchable table of site visitors, complete health-questionnaire answers, available site metadata, and subscriber email/time. Keep the product generalized across fruits.

The user explicitly requested health-answer storage on 13 October 2026. This supersedes the earlier request to disable persistence for this planned feature. Visitor consent remains separate from newsletter consent. Existing classification and recommendation behavior must continue when storage is declined or unavailable.

Implement persistence through Next.js server routes and Supabase. Do not edit Python backend code or README. This is a follow-on plan to docs/fyp/plans/mom_1_1_frontend_plan.md; reconcile existing phase completion before starting. Implement one phase at a time, run the frontend build, commit as feat(phase-N): ..., and stop for review. Assign phase numbers after reviewing existing progress rather than assuming all six phases are signed off.

## Current implementation findings

- HealthProfileModal collects country and five conditions: diabetes, hypertension, anemia, constipation, and weight management. Each answer can be yes, no, or not_sure.
- Its active submission callback is session-only; localStorage and backend persistence are commented out.
- The form currently maps no and not_sure to false for recommendation compatibility. Store original answers separately without changing classifier/recommendation semantics in this feature.
- /api/profile POST acknowledges success but does not persist; GET delegates to a backend that currently returns no stored profile. The old single-file design cannot separate multiple visitors.
- /api/subscribe writes local JSON/text, optionally forwards to Google Sheets, and attempts a backend copy. Local writes are unsuitable as authoritative persistence on ephemeral/serverless hosting and can race.
- There is no admin authentication or durable per-visitor identity. The locale cookie and subscriber timestamp exist; a general analytics pipeline does not.

## Database evaluation

Free-tier details checked on the planning date; verify again before provisioning.

| Option | Relevant free allowance | Fit and limitations |
| --- | --- | --- |
| Supabase | 500 MB PostgreSQL database, 1 GB file storage, 50,000 monthly active Auth users, two active projects | Recommended: integrated Auth, SQL, row-level policies, Next.js integration, and a local CLI stack. Hosted free projects can pause after one week of inactivity. |
| Neon | Latest 2 October announcement: 1 GB database/project, 100 CU-hours/project/month, 100 projects; managed Better Auth also available | Strong alternative with more database storage. Compare current auth integration and local parity before choosing; older documents still show 0.5 GB. Many projects are not pooled capacity for one app. |
| Oracle Autonomous Always Free | Two databases, each with 20 GB, with regional and service limitations | Largest SQL allowance of these choices. More operational/integration work for this Next.js app; inactive databases stop after seven days and can later be reclaimed. |

Recommendation: Supabase for the first version. Neon is a credible alternative, including managed authentication; do not evaluate it as database-only. Oracle is attractive if capacity becomes the dominant requirement, but is not the preferred initial integration.

No free hosted tier promises unlimited storage or guaranteed summit availability. Keep images, model weights, and camera frames out of the database. As a planning illustration, 10,000 compact 2 KB records occupy about 20 MB before indexes, history, audit entries, and platform overhead; measure actual table growth after seeding representative data.

## Identity and collection boundaries

Use a random opaque visitor token in a server-issued HttpOnly cookie, store only its hash, and resolve it server-side. Never accept a client-supplied record UUID as proof of ownership. Use a separate visit/session ID for session metadata.

This identifies a browser session/profile, not a verified person. Clearing cookies or switching devices can create another visitor. Shared summit computers need a visible New visitor/reset action that rotates identity and clears questionnaire state. Do not merge health records merely because somebody enters a subscriber email; email ownership is unverified unless a verification flow is added.

Collect the existing country and questionnaire answers after explicit storage consent. Metadata for version one: first/last seen, selected language, capture mode (upload/camera), application environment, completed scan count, and session timestamps. Classify new telemetry as proposed collection rather than claiming it already exists. Store timestamps server-side in UTC and display Asia/Karachi with a timezone label. Country is self-reported, not geolocated.

Do not add names, age, phone, precise location, fingerprinting, raw IP histories, or image retention without a separate requirement. Use short-lived abuse-control identifiers where necessary, distinct from visitor analytics. Consent records specify purpose, version, and grant/withdrawal time; marketing consent is independent.

## Proposed schema

| Table | Key fields |
| --- | --- |
| admin_accounts (private) | auth_user_id, unique normalized username, role, enabled, created_at; restricted username-to-Auth identity mapping |
| visitors | id, hashed opaque token, first_seen_at, last_seen_at, locale, current consent state |
| visitor_sessions | id, visitor_id, started_at, last_seen_at, locale, environment, capture mode, completed scan count |
| health_profiles | visitor_id unique FK, country, five original answer fields, questionnaire_version, created_at, updated_at |
| consents | visitor_id, purpose, policy_version, granted_at, withdrawn_at |
| subscribers | id, unique normalized email, subscribed_at, status, consent_version, source; optional originating session reference |
| admin_audit_logs (private) | actor ID, action, target ID, timestamp, outcome; no raw health answers or credentials |

Condition values: yes, no, not_sure. Represent missing/unanswered explicitly; do not fabricate a negative answer. Foreign keys and deletion behavior must support complete visitor erasure. Add indexes for timestamps, supported filters, subscriber email, and relationships. Preserve original subscription time on duplicate submission. Avoid storing every live camera inference as a record; aggregate completed activity and debounce metadata updates.

## Authentication and authorization

Supabase password authentication uses email or phone, not a native username. Provide the requested username UI by resolving a restricted admin alias on the server, then authenticate using its associated Auth email. No browser-visible admin directory and no custom password table.

- Provision individual administrator accounts; no public admin signup, shared default password, or hardcoded credentials.
- Use verified server-side Auth identity plus an enabled private admin role check on every admin page, API route, export, and mutation. Route hiding is not authorization. Follow current Supabase SSR guidance; do not trust getSession alone.
- Use server-managed cookie sessions with HttpOnly, SameSite, Secure on HTTPS, defined idle/absolute expiry, session refresh, and logout. Keep Auth tokens out of browser localStorage for this admin flow.
- Generic login errors, persistent throttling across instances, and short-lived login-attempt counters. Test both application and provider limits because requests originate from the Next.js server.
- Require authenticator-app MFA before exposing real health data in the hosted environment; enforce assurance level on APIs and database policies as well as UI. Seeded local demos use fictional records.
- Row-level security denies anonymous reads and general authenticated access. Admin queries use the verified user's session so policies apply. Visitor writes pass through narrow validated server operations; privileged credentials never enter client bundles and must not be used as a blanket admin read bypass.
- Protect mutations with origin/CSRF validation, input schemas, request limits, and parameterized queries. Disable shared caching of admin responses. Check current role status so disabled admins lose access without waiting for JWT claims to expire.
- Audit health-record views, exports, and deletion. Keep personal data out of logs, URLs, analytics, and error messages.

## Dashboard experience

Routes: /admin/login and /admin. Tabs: Visitors, Health profiles, Subscribers, Activity. Default view is a paginated matrix with visitor ID, country, locale, five answer columns, first/last seen, profile update time, and consent status. Keep subscribers in a separate email/time table; an originating session link is context, not proof of identity.

Features: server-side search, sort and pagination; country/date/locale/condition filters; column visibility; record details; empty/loading/error states; logout; database readiness status. Summary counts describe visitors or subscriptions, not verified unique people. Translate interface strings in English, Urdu, and Arabic; validate RTL tables.

CSV export is authorized, audited, bounded, and protected against spreadsheet-formula injection. Default export excludes health fields; a deliberate health export remains available to authorized admins. Implement consent withdrawal and record deletion with explicit confirmation and cascading removal where appropriate. Set a documented retention period before real collection; proposed starting point is 90 days for demo visitor/health data, with separate subscriber retention while subscribed.

## Persistence and deployment flow

Browser -> validated Next.js route -> Supabase -> protected admin query -> dashboard.

Replace /api/profile persistence with per-visitor database access rather than forwarding health answers to the inference server. Hydrate only the current visitor's opted-in saved profile. Never return another visitor's profile or store health information in browser localStorage. Keep session-only questionnaire use available without storage consent.

Make /api/subscribe database-first and idempotent. Return success only after durable insertion/upsert. Optional Sheets delivery becomes a non-authoritative integration; retire the backend subscriber copy in the frontend route without editing Python. Import existing subscriber JSON using a validated, repeatable local script with a dry run, duplicate handling, timestamp preservation, and no sensitive console output. Do not infer historical health profiles from subscriber data.

On write failure, show a truthful localized status and retain form state for explicit retry; do not report Saved or leave a hidden queue of sensitive records. Persisting metadata must not block classification. Public collection endpoints cannot list records or query email existence.

Proposed environment: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, server-only SUPABASE_SECRET_KEY, APP_BASE_URL, and application session configuration. Prefer server-only clients for this architecture. Keep environment files untracked; document example values only. Never repurpose CLASSIFY_API_URL or mix local/cloud keys.

For an internet-independent summit demo, run Supabase locally using CLI plus Docker with the same schema and policies, fictional seed data, and separately provisioned admin credentials. Download required container images beforehand. No implicit cloud fallback and no automatic local-to-cloud health-data synchronization. Cloud data will not appear locally unless deliberately transferred. Test laptop memory/CPU alongside classifiers before adopting this setup. Supabase Studio is a developer tool, not the application's admin dashboard.

## Phased implementation and acceptance

1. Foundation: schema migrations, constraints, RLS, local configuration, seed data, environment documentation. Accept only after anonymous/non-admin reads and cross-visitor writes are denied and migrations work on a clean database.
2. Admin security: username/password login, session lifecycle, role checks, throttling, hosted MFA, audit foundation. Test direct API requests, forged/expired sessions, disabled accounts, logout, CSRF, and non-admin access.
3. Collection: questionnaire consent, original answers, per-visitor persistence, metadata, database-first subscription, dry-run imports. Test two independent visitors, a shared-kiosk reset, repeated submissions, concurrent duplicate email, refusal of storage, withdrawal, and database outages.
4. Dashboard: translated matrix/tabs, pagination, filters, summaries, controlled export/deletion. Check queries against representative seeded volume, RTL, no personal data in logs/cache, formula-safe exports, and permission enforcement.
5. Demo readiness: local stack runbook, clean fictional seeds, export/restore procedure, capacity checks, and rehearsal without internet. Confirm existing manual/live classification still behaves correctly with storage unavailable.

Each phase ends with relevant behavioral checks, npm run build inside frontend, required commit, and review. Planning does not create accounts, provision cloud resources, upload existing records, or implement these phases.

## Sources

- Supabase free limits and pausing: https://supabase.com/pricing
- Neon updated free allowance and managed Auth: https://neon.com/blog/neon-free-plan-1-gb-per-project
- Oracle free capacity: https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
- Oracle inactivity and service limitations: https://docs.oracle.com/en-us/iaas/autonomous-database-serverless/doc/autonomous-always-free.html
- Supabase password identity: https://supabase.com/docs/guides/auth/passwords
- Supabase Next.js SSR identity verification: https://supabase.com/docs/guides/auth/server-side/nextjs
- Supabase database policies: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase MFA: https://supabase.com/docs/guides/auth/auth-mfa
- Supabase rate limits: https://supabase.com/docs/guides/auth/rate-limits
- Supabase local setup: https://supabase.com/docs/guides/local-development/cli/getting-started
