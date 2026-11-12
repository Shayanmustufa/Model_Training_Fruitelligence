# Optional Google accounts and public guest access

Implementation policy, 2026-11-12. Production rollout and a real Google callback
must be verified separately; local integration tests do not prove deployment.

The homepage and classifier always allow guests, independently of the auth
database and the stored `require_visitor_login` setting. That switch remains off
and cannot be enabled through the administrator settings endpoint.

`/login` offers one unchecked disclaimer/storage agreement and **Sign in with
Google**. `/register` redirects to this shared screen. The server validates the
agreement and binds its version and locale to OAuth state before redirecting.
Google supplies the identity; new visitors are registered and returning Google
users sign in through the same button. No application password, verification
email, or application MFA is required. Google may show its own account checks.

New auth identity, provider account, visitor and consent records are provisioned
in one database transaction. Failure rolls back onboarding without issuing a
session. Signing in again never recreates withdrawn storage consent. Account
linking is disabled: matching legacy password/admin emails do not automatically
become Google accounts. Existing records are preserved.

`/account` offers current consent status, explicit renewal, withdrawal and account
deletion. Google-only destructive actions require a verified authoritative
session created within five minutes. Account APIs enforce ownership and CSRF;
public account deletion cannot delete administrators.

Stored health profiles and scans require explicit current consent. A verified
public Google account takes precedence over a guest cookie; the two histories
are never silently merged. With withdrawn account consent, collection does not
fall back to a guest history. Administrator cookies do not authorize account
health storage. Guests choose storage separately through `fyp_guest`. Selecting
session-only use saves nothing and does not require the auth/database service.
Classification results remain available if optional scan persistence fails.

Administrator access remains through `/admin/login` with a provisioned verified,
enabled administrator and its password. Membership checks, CSRF, rate limits,
eight-hour absolute and thirty-minute idle sessions remain. Application MFA is
excluded by request, including for previously enrolled accounts; existing factor
records are retained. MFA routes cannot enroll or challenge users. The legacy
`ADMIN_MFA_REQUIRED` environment value does not enable application MFA.

Public email/password signup/sign-in, verification and password-reset flows
remain unavailable. Administrator credential login is the only password flow.
SMTP is deferred. Unsupported providers, account linking and direct ID-token
onboarding are denied. Google sign-in requires both server-only
`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`; see [setup](./google-sign-in.md).

Visitor sessions created before the fixed restoration boundary in the auth
policy are rejected. Administrators retain independent session eligibility.
Fresh Google login is required; no shared-secret rotation or schema migration
is needed for the restoration.

Validation and remaining configuration evidence are recorded in the
[restoration audit](./google-auth-restoration-audit.md).
