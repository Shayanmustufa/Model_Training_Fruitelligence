# Public guest access and administrator authentication

Public authentication is disabled as of 2026-11-10. This supersedes public
registration and the temporary Google onboarding implementation.

The homepage and classifier always allow guests. The saved
`app_settings.require_visitor_login` value is ignored. The admin settings screen
shows this fixed policy, and its authenticated update endpoint rejects attempts
to change it. Existing account and visitor records are preserved.

Public `/login`, `/register`, `/account`, `/forgot-password`, `/reset-password`,
`/verify-email`, and `/mfa` pages redirect to `/`. Their account and onboarding
APIs return 404. The auth API permits only administrator credential login,
session lookup, logout, and the configured authenticator enrollment/challenge
endpoints. Disabled, unverified and non-administrator accounts cannot sign in,
even with a valid old password. Old visitor auth sessions are not recognized.

Use `/admin` for administration; it redirects unauthenticated visitors to
`/admin/login`. Administrator membership checks, CSRF protection, rate limits,
configured authenticator MFA, eight-hour absolute sessions and thirty-minute
idle sessions remain enforced. Administrators are provisioned with the existing
owner-only setup script. Public password reset and email verification are
unavailable; administrator authenticator MFA has no SMTP dependency. Google
OAuth credentials do not enable public onboarding.

Questionnaire and scan storage use explicit guest consent and the `fyp_guest`
cookie. Auth cookies, including administrator and former visitor sessions, do
not authorize health storage or expose old account-linked health data. A
session-only questionnaire and scans without guest consent work without the
auth database. Newsletter consent remains separate. Previously retained records
remain available only through protected administrative access and existing
retention rules.

Validation:

- `npm run test:auth` or `npm run test:admin-auth`: isolated database tests for
  blocked public onboarding, administrator eligibility, MFA, CSRF, deadlines,
  throttling, legacy-session rejection and unrestricted public access.
- `npm run test:guest-privacy`: explicit guest storage, no implicit storage from
  old auth cookies, database-independent session-only use and isolated deletion.
- `npm run test:auth-routes`: opt-in live **development-only** HTTP fixtures for
  route denial, redirects, guest access and immutable access settings.
- `npm run i18n:check` and `npm run build`.

No schema migration, account deletion, or new environment switch is required.
