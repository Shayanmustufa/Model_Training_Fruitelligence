> **Implementation update, 2026-11-12:** Optional Google registration/login and
> account controls are restored locally with one disclaimer checkbox and Google
> button. Public email/password onboarding and Gmail SMTP remain deferred.
> Application MFA is excluded by user request. Administrator password login and
> guest classification remain independent. See the [current access policy](./public-access.md)
> and [audit/release evidence](./google-auth-restoration-audit.md). All details
> below are historical, including MFA and SMTP activation instructions; do not
> follow them to enable currently deferred flows.

# Phase 8: accounts and access

Phase 8 runs on the isolated Neon **development** branch. The production branch
and existing Vercel deployment are unchanged. The first development administrator
is `fruitelligence@gmail.com`. Its generated password is stored only in the
ignored local file `../../.dev-runtime/phase8/first-admin-password.txt` (from
the repository root: `.dev-runtime/phase8/first-admin-password.txt`). Sign in at
`/admin/login` with the stored password. Authenticator MFA is temporarily
disabled via `ADMIN_MFA_REQUIRED=false` while Gmail SMTP setup is deferred.

Public registration requires the versioned health and scan storage agreement.
Email verification is required before login. The access switch defaults to off,
so guests may continue to use the homepage and classifier. When it is on, both
the homepage and `/api/classify` require a verified account with current consent.
The admin setting and every admin route require an enabled administrator.
While `ADMIN_MFA_REQUIRED=false`, a verified admin account and a current password
session suffice. A session expires after eight hours; an admin session also
expires after thirty minutes of inactivity. When MFA is enabled again, each
admin session must prove a second factor before accessing the portal.

Account settings can renew consent, erase stored visitor data on withdrawal,
and delete a public account after password confirmation, or a Google sign-in
within the last five minutes for Google-only accounts. Administrator account
deletion is blocked through the public account API. Phase 9 connected
questionnaire, scan, and subscriber collection; Phase 10 added the full
`/admin` portal. See `phase-9-collection.md` and `phase-10-admin-portal.md`.

## Gmail SMTP to-do

- [ ] When ready, enable Google 2-Step Verification for `fruitelligence@gmail.com`.
- [ ] Generate a Gmail App Password and add `GMAIL_SMTP_APP_PASSWORD` to ignored
  `frontend/.env.local`. The sender `GMAIL_SMTP_USER=fruitelligence@gmail.com`
  is already set locally. Use an App Password, never the regular Gmail password.
- [ ] Send a real verification and password reset email to a test account, then
  verify the links and inbox delivery before enabling public signups.
- [ ] Set `ADMIN_MFA_REQUIRED=true` in the server environment, restart the app,
  then enroll an authenticator from `/admin/mfa` and save its recovery codes.
  Enrolled administrators will receive an MFA challenge on every new login.

The application rejects signup and email reset requests with a service error
while Gmail credentials are absent. Existing verified administrator login and
guest access remain available. Gmail delivery itself has not been tested yet.

## Local checks

From `frontend/`, run `npm.cmd run test:auth`, `npm.cmd run test:db`,
`npm.cmd run db:check`, `npm.cmd run i18n:check`, and `npm.cmd run build`.
With the FYP server running locally and `TEST_APP_URL` set to its origin,
`npm.cmd run test:auth-routes` creates and removes a disposable development
account while checking real HTTP consent and deletion routes.
The auth test uses a temporary in-memory PostgreSQL database and an injected
mail sender; it does not send real email. It checks signup consent, verification,
reset, denial for public users, MFA enrollment and recovery, disabled admins,
logout, session deadlines, and the access switch. Apply reviewed migrations to
the development branch with `npm.cmd run db:migrate`; production migration is a
Phase 11 task.

## Google onboarding without SMTP

Visitors can now register and sign in with Google while Gmail SMTP setup is
pending. Configure the server-only `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
using the exact origins and callback URI in [Google sign-in setup](./google-sign-in.md).
New Google registrations still require the current storage consent. Existing
password accounts keep their original login method; Google does not auto-link
them. SMTP remains required for password signup, verification and password reset.
