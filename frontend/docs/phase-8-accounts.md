# Phase 8: basic accounts and progress

The [basic accounts plan](./basic-accounts-plan.md) replaces the historical Google/SMTP direction. See the [current access policy](./public-access.md) for account, guest and administrator behavior.

## Local setup

Use the existing ignored environment file. Required account settings are `DATABASE_URL` (restricted pooled development role), `BETTER_AUTH_URL`, and `BETTER_AUTH_SECRET` (32+ characters). Migration scripts additionally need `DIRECT_DATABASE_URL` and `APP_DATABASE_ENV=development`; they validate the recorded development endpoint. SMTP, OAuth and application MFA settings are unnecessary. Keep the existing classifier URL.

From this application directory, review the username migration, then run:

```powershell
npm.cmd run test:db
npm.cmd run db:migrate
npm.cmd run db:check
npm.cmd run test:basic-auth
npm.cmd run test:auth
npm.cmd run test:guest-privacy
npm.cmd run test:account-confirmation
npm.cmd run i18n:check
npm.cmd run build
```

The migration preserves legacy users and administrators with null usernames. Registration cannot change those records or claim provider identities by email. Existing administrator credentials remain valid through `/admin/login`; public users use `/register`, `/login`, and `/account`.

Commit the verified implementation as Phase 8 and stop for review. Production migration and deployment belong to a separate release increment. See the plan's verification record for checks actually completed. Historical Google and SMTP sources are preserved in the [archive](../archive/auth-experiments/INDEX.md).
