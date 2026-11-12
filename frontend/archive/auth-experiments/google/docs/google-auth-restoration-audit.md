> Archived 2026-11-12. Historical reference only; the [basic accounts plan](../../../../docs/basic-accounts-plan.md) is the new requested direction.

# Google restoration audit and delivery evidence

Date: 2026-11-12
Scope: academic FYP application; optional Google accounts, explicit storage,
administrator password login, no application MFA, no Gmail SMTP.

## Findings and reuse decisions

| Finding | Severity / evidence | Correction and validation |
|---|---|---|
| Post-commit consent provisioning could leave an auth identity visible before onboarding finished. | High, historical `3770472` [auth configuration](../../../../src/lib/auth/config.ts); installed Better Auth `db/with-hooks.mjs` queues `create.after` until after commit. | Reuse consent validation but provision visitor/consent in `account.create.before` using the same captured Drizzle transaction as identity creation. Trigger-failure/retry and concurrent-callback integration tests pass. |
| Historical account profile saves ignored the session-only choice. | High, historical collection service inspected against `28dd36d`. | Explicit session-only saves return before auth/database access. Browser session-only questionnaire submission stays local. Migrated database tests pass for no writes/no database use. |
| Historical public guard could fail classification when auth/settings database was unavailable. | Medium, historical `access-core.ts` public guard. | Keep current unconditional guest public access; do not restore the historical login-enforcement switch. Optional collection failure still cannot replace an inference result. |
| Existing account and guest cookies needed explicit precedence and consent isolation. | High, [collection service](../../../../src/lib/collection/service.ts). | Verified public account takes precedence; missing/withdrawn account consent never falls back to a guest cookie. Admin cookies do not authorize health storage. Account/guest/cross-owner and withdrawal tests pass. |
| Legacy Google sessions needed an explicit restoration boundary. | Medium, historical Google sessions remain stored. | Require visitor session creation on/after `2026-11-11T19:00:00Z` (2026-11-12 midnight Karachi), a verified Google-only identity and no admin membership. Old password visitors cannot sign in. Admin session eligibility remains independent; raw session endpoint and guard tests cover rejection. |
| Provider-email verification must cover existing users too. | High, identity verification boundary. | Installed provider option plus `validateUserInfo` checks Google verified email for every OAuth login, not only user creation. New/existing unverified-provider tests pass. |
| Google test command no longer exercised signup. | Missing evidence, current `test-google-auth.ts` had imported administrator-only tests. | Restore the real installed Better Auth handler/cookie/state/database fixture and mock only provider transport. Expanded provider integration passes. |
| Historical interface split registration and login. | Product mismatch with user feedback. | Shared checkbox + Sign in with Google screen creates or signs in an account. Server validates current agreement and binds it to state on every start. Existing-account login never renews withdrawn storage consent. |
| MFA requirement conflicted with approved simplification. | Product mismatch, user feedback 2026-11-12. | Disable application MFA in server policy/plugin and route allowlist; preserve enrolled data, password/admin membership checks and eight-hour/30-minute deadlines. MFA pages redirect rather than enroll/challenge. |
| Delayed initial profile fetch could override an explicit session-only choice. | High, [classifier profile initialization](../../../../src/components/sections/AIClassifierDemo.tsx). | Track explicit-choice revision and ignore older profile responses. Behavioral delayed-response tests pass for both session-only and saved choices; normal loading and Live Demo gates pass. |
| Provider account keys lack a database uniqueness constraint. | High under concurrent different-email/same-Google-subject signup, inspected existing schema. | The sole application Google account writer takes a transaction-scoped advisory lock per Google subject and rechecks its binding before insertion. Expanded concurrent callback test passes with one surviving user/binding/consent and no orphan identity. No migration required; owner-side manual inserts must retain identity uniqueness. |
| HTTP wrapper parsed empty OAuth redirects as JSON and replaced them with 503. | High, confirmed live development callback failure despite passing direct-handler tests. | Preserve 3xx responses, Location and cookies before JSON filtering. Rebuilt frontend successfully; live callback regression is included in the development HTTP checks. |
| Local Google credentials are absent. | External configuration gap; names/presence inspected without printing secrets. | Provider wiring and server-side examples prepared. Real Google Cloud client credentials, console callback registration and live-provider verification remain pending. |

The original account service, ownership model, privacy actions, verified Google
identity flow, disabled linking, rate limits and translations were reused where
their logic matched the approved scope. No historical commit was reverted wholesale.
No schema migration, real-account deletion or factor-data erasure is required.

## Version and source checks

Installed Better Auth and Drizzle adapter: **1.7.18**. Inspected local adapter
transaction dispatch, `createOAuthUser`, `getWithHooks`, transaction hook queue,
provider validation and OAuth state flow. Local Next.js route/page documentation
was consulted before route restoration.

Relevant official advisories checked:

- [OAuth state misuse, GHSA-965c-763c-88jm](https://github.com/better-auth/better-auth/security/advisories/GHSA-965c-763c-88jm): patched in 1.7.7.
- [Provider verified-email handling, GHSA-9hm7-xhfp-cx58](https://github.com/better-auth/better-auth/security/advisories/GHSA-9hm7-xhfp-cx58): stable fix 1.7.16.
- [PostgreSQL adapter concurrent rate limits, GHSA-44jh-23m7-hpcf](https://github.com/better-auth/better-auth/security/advisories/GHSA-44jh-23m7-hpcf): Drizzle/Better Auth fix 1.7.7.

The installed stable versions exceed those patch versions. This bounded check
is not a claim that every dependency or every advisory has been audited.

## Validation status

| Check | Evidence/status |
|---|---|
| Google provider integration | Passed: registration/repeat login, SMTP independence, current agreement/locale, missing credentials, unsupported/direct-token flow, state cookie binding/tampering/expiry/replay, foreign callback, provider cancellation/exchange failure, verified email, no linking/admin elevation, rollback/retry and concurrent callback |
| Account/guest integration | Passed on migrated PGlite: session-only independence, explicit storage, cookie precedence, current/withdrawn consent, owner isolation, confirmation freshness, renewals, cascades, route CSRF/no-store and administrator deletion protection |
| Targeted UI/service/auth lint | Passed, including the final auth HTTP wrapper |
| Translation validation | Passed for EN/UR/AR |
| Administrator regression | Passed: membership/verification, credential login, legacy visitor denial, enrolled-factor preservation without challenge, CSRF, throttling, revocation/logout, eight-hour absolute and thirty-minute idle deadlines |
| Final type check / production build | Passed after the HTTP redirect correction; build used existing Next.js WASM fallback outside the sandbox because Windows SWC cache ownership checks blocked sandbox execution |
| Classifier/profile/collection/deployment regressions | Passed: proxy payload/Server-Timing/storage-failure isolation, session-only scan exclusion, delayed-profile choice, Live Demo cadence/lifecycle, collection input/retention-cutoff validation, production database endpoint guards and authentication origins. Full live retention deletion job was not executed. |
| Live development HTTP fixture | Passed against built FYP on localhost:3100 and recorded Neon development branch: Google entry/redirects, missing-state callback 302, disabled public password/MFA routes, unauthenticated account denial, guest home/profile with stale login-required setting, administrator password/no-MFA/CSRF/logout and immutable settings. Disposable fixtures cleaned up. |
| Browser Google entry | Passed with temporary dummy server-side Google values and intercepted OAuth-start request: checkbox initially unchecked, button enables on agreement, expected provider/consent payload, unavailable-provider error, no public email/password fields. Missing-real-credential screen also verified. This is not real Google authentication. |
| Real Google callback | Not run: client ID/secret absent locally; console access/settings unverified |
| Production release | Not performed; separate deployment increment follows Phase 8 review |

## Configuration and release follow-up

Follow [Google setup](./google-sign-in.md). Register exact callback URLs for
`http://localhost:3000` and `https://fruitelligence.vercel.app`, each with
`/api/auth/callback/google`; local port 3000 must serve the academic FYP app.
Keep credentials server-only and enter secrets through ignored local/hosting
configuration, not chat or Git. Use the existing production project, restricted
runtime database and separate development/preview credentials.

Phase 8 automated validation/build and local HTTP/browser checks passed. Commit
only intended work, then stop for review. Production environment changes/redeployment and a real Google
browser test belong to the next release increment. SMTP remains deferred.
