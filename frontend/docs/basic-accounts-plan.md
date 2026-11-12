# Basic username/password accounts and user progress

Date: 2026-11-12
Status: Implemented locally on the recorded development branch; pending review and separate production release.
Supersedes the public Google/SMTP direction. Production is unchanged by this increment.

## User experience

- Register: username, password, and an unchecked disclaimer/storage agreement.
- Sign in: username and password. No Google account, email address, verification
  email, SMTP configuration, OAuth console, or application MFA.
- After sign-in, open **My progress**: saved profile, scan totals, most recent
  activity, and paginated scan history. Keep the classifier available to guests.
- Account settings: change password using the current password, manage storage
  consent, sign out, withdraw stored data, and delete the account.

Use the existing application styles and EN/UR/AR translations. Keep forms short;
derive the display name from the username rather than asking for another field.
No separate email verification or OAuth onboarding pages are needed.

For this increment, "progress" means the user's saved questionnaire and completed
manual/upload scan activity over time. It does not mean a medical score, inferred
health improvement, or automatic live-video inference logs.

## Reuse the existing foundation

Keep Better Auth, its password hashing/session implementation, Neon, Drizzle,
the current user ID, consent tables, profiles, scan records, admin portal and
retention rules. Add the installed Better Auth username plugin and its client
counterpart. Do not build a second password/session system or a new database.

Important implementation detail: Better Auth's username plugin still uses its
email/password account model; its signup API requires name and email internally.
The public form will still ask only for username/password. A server-owned
registration service derives the name from the username and supplies a random,
non-deliverable internal address under the reserved `.invalid` domain solely to
satisfy that model. Never present it as a verified contact address, expose it in
the public account view, send mail to it, or accept a client-supplied internal
address. Keep automatic account linking and email-change/recovery flows disabled.
Confirm this flow against the installed version before implementing it.

Public username accounts do not require verified email. Update public-session
eligibility accordingly, while keeping the existing administrator's verified,
enabled membership and credential checks intact. Do not mark every new account's
email verified simply to bypass the current guards.

Reference: [Better Auth username plugin](https://better-auth.com/docs/plugins/username).

## Implementation order

### 1. Audit and database migration

1. Confirm the installed username plugin's signup/sign-in endpoints, normalization,
   schema fields and password verification behavior using installed source.
2. Add nullable username fields to the existing auth user schema using reviewed
   Drizzle migrations. Preserve legacy and administrator rows without inventing
   usernames for them. Enforce normalized case-insensitive uniqueness in the
   database, not only a preflight availability query.
3. Use immutable lowercase usernames, 3–30 characters, letters/numbers/underscores.
   Reject reserved administrator/system names. Test simultaneous registration and
   case collisions. Hide internal email fields from all public summaries.
4. Preserve all existing data and inspect the restricted runtime grants. Apply
   migrations only to the recorded development branch initially. Never recreate
   auth tables or copy development data to production.

### 2. Registration and sessions

1. Add a same-origin, rate-limited registration endpoint accepting username,
   password and versioned consent. Reuse the library's supported server signup
   method. Keep the raw email signup route unavailable externally so arbitrary
   client emails or role fields cannot bypass the wrapper.
2. Commit user, hashed credential account, visitor and consent atomically. Adapt
   the audited transaction mechanism from the Google work to credential creation;
   do not reuse OAuth-only hooks or post-commit consent compensation unchanged.
3. Add username/password sign-in and logout. Keep passwords hashed with the auth
   library, HTTP-only secure production cookies, CSRF checks, throttling and
   authoritative session expiry. Never log passwords or return password hashes.
4. Keep administrator pattern login through `/admin` separate; public signup
   cannot create/elevate administrators. The primary pattern is configurable in
   the protected panel and a server-only recovery pattern remains available.
   No application MFA or SMTP dependency.
5. Keep guest access and session-only questionnaire use independent of the auth
   database. Remove Google callbacks/provider configuration from the active flow
   when the replacement is ready. Reject old public sessions at the transition
   without revoking unrelated administrator sessions.

Use the existing 12-character password minimum and eight-hour session duration
for the first version. Administrator sessions retain their thirty-minute idle
limit. Avoid adding remember-me or password-policy complexity to this increment.

### 3. Saved progress and account controls

1. Reuse immutable user ID → visitor → profile/scans ownership. Username changes
   must never be used to join history or accidentally merge identities.
2. Make `/account` the progress view: saved profile, total scans, accepted versus
   unrecognized counts, last scan/last activity, and a newest-first paginated
   history with date/time, fruit/variety and confidence. Derive summaries from
   existing records; no separate progress table is needed for this scope.
3. Add an authenticated, no-store, ownership-scoped progress query/endpoint.
   Ignore client-provided user IDs. Administrators retain their existing portal
   views; never expose another user's profile/history on a public account page.
4. Preserve explicit storage consent, account/guest precedence, no silent guest
   history merge, session-only scan exclusion and the delayed-profile-response
   privacy fix. Signing in must never renew withdrawn consent.
5. Require the current password for password change, account deletion and consent
   withdrawal. Revoke other sessions on password change. Withdrawal removes
   account-linked stored profile/scans; the account can remain for future use.
6. Keep existing 180-day inactive visitor retention and disclose that retained
   progress can expire. An account surviving retention must not silently recreate
   consent or deleted history when it signs in again.

No self-service forgotten-password flow in this first version. Recovery is a
verified administrator-assisted reset through an owner-only tool: never display
old passwords, do not use public security questions, audit the reset, revoke
existing sessions and require a password change after a temporary reset. Agree
how the administrator verifies ownership before offering this operational flow.

### 4. Replace and archive the remaining provider-specific code

Already archived safely during planning:

- Three historical Google setup/audit/plan documents, with pointers at their old
  paths so existing references still resolve.
- Two unimported SMTP helper modules, stored as `.ts.txt` historical sources so
  Next.js/TypeScript do not compile their old imports from the archive.

See [archive inventory](../archive/auth-experiments/INDEX.md) and its checksum
manifest. Archive files belong inside this application, not the independent
pitching repository.

During implementation, after switching callers and tests:

- Move the active Google form and provider integration test to inert archive
  sources; remove/update the Google npm test entry rather than leave it broken.
- Remove provider configuration, OAuth-only hooks, unused mail interfaces,
  environment examples and inactive recovery/MFA UI only after checking imports.
- Keep shared auth/session/consent/account services and administrator login.
- Retain old account/provider rows for data preservation; no automatic linking,
  credential conversion or merging. Google-only accounts cannot acquire a new
  password merely by claiming their old email. Define verified administrator
  migration assistance if any such real accounts exist.
- Keep compatibility redirects for retired pages where useful. Update active
  policy/setup instructions and archive status so historical docs are never
  mistaken for current deployment instructions.

The Google form/provider test and inactive MFA panel are now inert archive sources. Shared account/session/consent services and legacy database records are retained.

### 5. Verification, commit and review

- Migrated isolated database tests: username uniqueness/case/concurrency, atomic
  registration rollback, real password hashing/login, failed-login throttling,
  expiry/logout, account password changes and session revocation.
- Public route tests: no email/Google dependency, consent and CSRF enforcement,
  generic login failures, no role injection, internal fields kept private.
- Progress tests: per-owner totals/history/pagination, empty/expired history,
  cross-user denial, account/guest isolation and consent withdrawal/deletion.
- Administrator regressions: existing account still logs in, enabled/verified
  membership enforced, no public elevation, deadlines retained, no MFA prompts.
- Browser checks: register → login → save questionnaire → manual scan → see
  progress → logout/login and see the same data; EN/UR/AR/mobile; session-only use.
- Run translation validation, targeted lint/type checks, classifier/privacy
  regressions and `npm run build` in the academic frontend. Use disposable
  development fixtures and keep production untouched during this increment.
- Commit the completed Phase 8 implementation, then stop for review. A separate
  deployment increment applies the reviewed production migration and release.

## Acceptance criteria

A new user can register with a username/password and agreement, sign in without
email or Google setup, and retrieve only their own saved profile and scans after
logging out and back in. The administrator can identify accounts and review their
consented activity using the existing portal. Guest classification behaves as
before. No password, hash or internal email appears in a public response. No
SMTP/OAuth configuration is required for basic accounts.

## Development verification ? 2026-11-12

- Reviewed additive migration `0005_basic_username_accounts`: nullable legacy fields, `lower(username)` unique index and lowercase format check. Clean/repeat isolated migrations and schema integrity checks passed; migration applied only to the recorded development branch. Restricted runtime grant audit passed before and after. Production was not queried or changed.
- Real Better Auth/PGlite integration passed: server-only signup, current consent, role/email injection and cross-origin rejection, concurrent uniqueness, forced consent failure rollback, password hashing/login, persistent throttling, password rotation/revocation, deadlines, legacy public session denial and logout. Administrator regression passed verified/enabled membership, no elevation, preserved MFA records with no prompts, idle/absolute deadlines and logout.
- Progress, account-confirmation and guest/privacy suites passed owner-only summaries/pagination, consent/empty data, password confirmations, erasure, no guest merge and session-only independence. Existing classifier proxy, live profile, live classification and detector regressions passed.
- Local HTTP tests passed retired-provider/raw-email endpoint rejection, administrator portal reads/exports/deletions, guest questionnaire/manual scan deduplication and cascading withdrawal, and immutable login settings, using disposable development fixtures.
- Browser on localhost:3100 passed register, login, save questionnaire, upload/classify, view accepted Ajwa scan with confidence, logout/login with the same records, password change, and password-confirmed account deletion. EN/UR/AR account screens rendered; Urdu/Arabic RTL at mobile width had no horizontal overflow. Rendered login/register checks passed in all three locales. Fixtures were removed through account deletion.
- Translation validation, TypeScript and targeted ESLint passed. Production build passed using the existing SWC WASM fallback; the native SWC binary remains invalid on this machine. The final build also passed after browser-driven country/variety localization fixes.

Self-service recovery and administrator-assisted reset tooling are deliberately unavailable: an ownership-verification process must be agreed before an operational reset flow is offered. Existing provider users remain preserved without automatic credential conversion. Production migration/release remains a separate review step.
