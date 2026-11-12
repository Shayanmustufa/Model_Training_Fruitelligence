> Archived 2026-11-12. Historical reference only; the [basic accounts plan](../../../../docs/basic-accounts-plan.md) is the new requested direction.

# Google-only public signup and login

Updated 2026-11-12. This describes the restored implementation, not a completed
production release. Gmail SMTP, public password registration, verification email
and password resets remain deferred. Application-managed MFA is excluded.

## Google Cloud setup

1. Select the Google Cloud project that owns Fruitelligence. Configure Google
   Auth Platform branding, support contact, privacy/homepage details and audience.
   Use External for public visitors; add allowed test users while in Testing.
2. Create a **Web application** OAuth client. Use identity scopes only:
   `openid`, `email`, `profile`. Review Google's publishing requirements for the
   actual application before opening onboarding to everyone.
3. Configure these exact origins and authorized redirect URIs:

   | Environment | Origin | Redirect URI |
   |---|---|---|
   | Local FYP | `http://localhost:3000` | `http://localhost:3000/api/auth/callback/google` |
   | Production | `https://fruitelligence.vercel.app` | `https://fruitelligence.vercel.app/api/auth/callback/google` |

   The default repository launcher serves the independent pitching frontend.
   Select the academic application with `-Frontend frontend` for these tests.
   A different selected port needs its own exact origin and redirect URI.
4. Enter `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the ignored local
   environment file and later in the existing FYP hosting project's server-side
   environment. Never put the secret into chat, Git, browser code or a
   `NEXT_PUBLIC_` variable. Both nonempty values are required; partial/missing
   configuration leaves Google unavailable without breaking administrator login.
5. Keep `BETTER_AUTH_URL` aligned with the callback origin above. Use exact
   trusted additional origins only when necessary. Adding a trusted origin does
   not register a Google callback or make cookies shared across aliases.
   Keep development/preview credentials and database separate from production;
   use an explicitly registered stable preview origin if needed.
6. Restart the application after local configuration; redeploy when changing
   hosting environment values. Verify the generated redirect URI and run the
   real-provider checklist below.

## Visitor flow

The visitor ticks an unchecked disclaimer/storage agreement and selects
**Sign in with Google**. This one flow registers a new account or signs in an
existing Google account. `/register` redirects to `/login`. There are no public
password/name fields, separate verification email or application MFA prompts.
Google can apply its own authentication checks.

The server validates the agreement/policy version and locale before redirecting,
binds them to protected OAuth state, and checks them again before provisioning
or issuing a session. Direct ID-token onboarding and unsupported providers are
blocked. New identity, provider account, visitor and consent records commit
atomically; failure issues no session and allows a clean retry.

Google emails must be verified. Matching existing password/admin accounts are
not linked automatically and must keep their administrator password method
where applicable. Google login cannot create or elevate an administrator.

Repeat sign-in does not renew withdrawn health-storage consent, even when the
entry disclaimer is checked. Account renewal is an explicit action on `/account`.
Withdrawal and deletion require a verified Google session created within five
minutes; refreshing an old session does not extend that deadline. Administrator
deletion is blocked. Guest history is never silently merged into an account.

## Checks

- `npm run test:google-auth`: installed Better Auth handlers, state/cookies and
  isolated migrated database; only provider transport is mocked.
- `npm run test:admin-auth`: administrator password eligibility and deadlines,
  blocked public password/MFA operations, CSRF, throttling and session guards.
- `npm run test:guest-privacy`: account/guest consent, ownership, session-only
  behavior, account confirmation and custom account route checks.
- `npm run test:auth-routes`: opt-in development-only live HTTP fixtures. Never
  point these fixture tests at production.
- Translation validation, targeted lint/type checks and `npm run build`.

Real provider checklist: use an allowed real account in a fresh browser; verify
unchecked button disabled, agreement, Google redirect, signup callback, account
page, logout/login through the same screen, cancellation, account collision,
withdrawal followed by repeat login without restored storage consent, explicit
renewal and account deletion. Repeat essential checks on the actual deployment
origin. A mocked integration pass does not prove credentials, Google audience,
callback registration or hosting configuration.

See [audit and current evidence](./google-auth-restoration-audit.md) and
[access/consent policy](../../../../docs/public-access.md).

References: [Better Auth Google provider](https://better-auth.com/docs/authentication/google),
[Google web-server OAuth](https://developers.google.com/identity/protocols/oauth2/web-server).
