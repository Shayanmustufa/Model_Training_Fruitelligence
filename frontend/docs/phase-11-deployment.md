> Current direction (2026-11-12): username/password accounts and progress replace public Google/SMTP authentication. This document preserves prior release evidence; its Google, SMTP and MFA setup instructions are historical. Follow the [basic accounts plan](./basic-accounts-plan.md), [current policy](./public-access.md), and [Phase 8 setup](./phase-8-accounts.md). The new migration and implementation must be reviewed before a separate production release. Do not deploy from this implementation increment.

# Phase 11: FYP deployment

## Google restoration release scope (2026-11-12)

The local implementation restores optional Google accounts with an agreed
disclaimer and one Google button. Public email/password onboarding and SMTP stay
deferred; application MFA is excluded by request. Guest browsing/classification
and administrator password/session protections remain. Google credentials and
exact callback origins must be configured before a real-provider release.
See [Google setup](./google-sign-in.md) and [audit evidence](./google-auth-restoration-audit.md).
This update does not claim a deployment; finish the Phase 8 build/commit/review
before the separate deployment increment. The release statuses and commands
below describe prior deployments. Do not follow historical SMTP/MFA activation
instructions for the restoration.

## Previous public access update (2026-11-10)

The production domain is `https://fruitelligence.vercel.app`. Public visitors
use guest access; registration, public login, Google OAuth and account routes
are disabled. `/admin` remains the protected administrator entry point. Set the
production `BETTER_AUTH_URL` to this domain. Existing account data is preserved;
guest health storage still requires explicit consent. See [public access](./public-access.md).
The release notes below describe the earlier accounts rollout.

This phase deploys only `frontend/` to the existing FYP Vercel project. The
pitching application, shared backend, and unrelated workspace changes are out
of scope. Production and development use separate Neon branches, runtime
passwords, administrator accounts, and Better Auth secrets.

## Release status

- The four Phase 7–10 commits are on GitHub branch
  `feat/fyp-neon-admin-preview`. The protected Preview is Ready and the user
  confirmed that its administrator dashboard loads. Pushing `main` triggers
  the production deployment.
- Neon project `agrovisoon-fyp` is in `aws-us-east-1`; the production branch is
  migrated with restricted runtime grants and a passing permission check. The
  development branch has fictional data.
- The production owner and newly generated runtime URL are held only in ignored
  `.dev-runtime/phase11/` files. They must never be committed or printed.
- The production frontend build and production endpoint guard tests pass.
- Vercel CLI is linked to the existing `distilled11/fyp-portfolio` project.
  Its root directory is `frontend` and its build region is `iad1`.
- The GitHub branch produced a Ready Preview at
  `https://fyp-portfolio-git-feat-fyp-neon-admin-preview-distilled11.vercel.app`.
  Branch-specific `DATABASE_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`,
  `CRON_SECRET`, and `ADMIN_MFA_REQUIRED=false` are configured and a new Preview
  build is Ready. The user confirmed the protected dashboard loads.
- The existing Vercel project requires Vercel sign-in. Its SSO and Git fork
  protection remain enabled. A CLI test created an automation bypass secret;
  it was immediately revoked and the project now reports zero bypass secrets.
- A separate production administrator was created for
  `fruitelligence@gmail.com` with a unique password stored locally in the
  ignored `.dev-runtime/phase11/first-admin-password.txt` file. Transfer it to
  a password manager and remove the temporary file after successful sign-in.
- The production Vercel environment has its restricted pooled `DATABASE_URL`,
  `BETTER_AUTH_URL`, unique `BETTER_AUTH_SECRET`, `CRON_SECRET`, and
  `ADMIN_MFA_REQUIRED=false`. The existing classifier URL is retained.
  `BETTER_AUTH_URL` uses the protected `git-main` alias; the two production
  project aliases are explicitly allowed with `BETTER_AUTH_ADDITIONAL_ORIGINS`
  so browser sign-in and same-origin account mutations work on each URL.
- The user chose to keep Vercel sign-in protection and release while Gmail SMTP
  remains unavailable. Public signup, verification email, and password reset
  fail closed until an App Password is configured. Enable administrator MFA
  after email setup and authenticator enrollment.

## Production database setup

The commands below require `APP_DATABASE_ENV=production` and the exact recorded
production owner host in `neon.project.json`. They also require a separate
`PRODUCTION_DATABASE_URL` using `fyp_runtime` through the production pooler.
The normal development commands remain restricted to the development branch.
Keep the two production URLs in process environment variables or ignored local
files, never in Vercel's application environment or a tracked file.

From `frontend/`, after loading those three variables into the current shell:

```powershell
node --import tsx scripts/test-deployment-guards.ts
node --import tsx scripts/db-migrate.ts --production
node --import tsx scripts/db-permissions.ts --production
node --import tsx scripts/db-check.ts --production
```

Only the pooled restricted `PRODUCTION_DATABASE_URL` value should be copied to
Vercel as its `DATABASE_URL`. A production administrator can then be created with
`ADMIN_EMAIL`, `ADMIN_NAME`, and a six-to-nine-dot `ADMIN_PATTERN` supplied through
the current process environment to `scripts/admin-create.ts --production`.
The script refuses to elevate an existing public account.

## Vercel release

1. Sign in to Vercel CLI and link the repository root to the **existing** FYP
   project. Verify its configured root directory is `frontend` and its server
   region is `iad1`. Do not create a second project.
2. Review existing Preview and Production environment variable names. Set
   `CLASSIFY_API_URL`, the pooled restricted `DATABASE_URL`,
   `BETTER_AUTH_URL`, a unique `BETTER_AUTH_SECRET`, a distinct six-to-nine-dot
   `ADMIN_RECOVERY_PATTERN`, `CRON_SECRET`, and
   `ADMIN_MFA_REQUIRED=false` for each environment. Never set
   `DIRECT_DATABASE_URL` or `PRODUCTION_DIRECT_DATABASE_URL` on Vercel.
3. Deploy a Preview from the prepared code and check homepage, classifier,
   unauthenticated admin denial, authenticated admin portal, scan collection,
   and CSV export. Preview must use non-production credentials and fictional
   records. Check the retention route rejects requests without its secret.
   The Preview is currently Vercel-protected, so an authenticated project member
   must open it. Do not add a persistent protection bypass for this check.
4. After Preview passes, run the reviewed production migration, grants,
   permission check, and first-admin setup. Deploy/push the reviewed commit to
   the existing production project. Check login, admin authorization, classifier,
   subscription storage, and runtime logs on the live URL.
5. Configure Gmail SMTP App Password in Vercel, test verification/reset email,
   then enable `ADMIN_MFA_REQUIRED=true` and enroll the authenticator. Record
   this deferred action in the Phase 8 to-do list until complete.

The daily `/api/cron/retention` job is configured in `vercel.json` and requires
the matching `CRON_SECRET`. Keep application owner credentials out of Vercel.
