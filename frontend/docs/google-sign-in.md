> **Historical setup, superseded 2026-11-10:** Public authentication is disabled.
> Google credentials do not enable it. The public website and classifier use
> guest access; only provisioned administrators can sign in through `/admin`.
> See [current access policy](./public-access.md). The instructions below are
> retained only as a reference for an explicitly approved future restoration.

# Google account onboarding

Google sign-in uses the existing Better Auth accounts and restricted runtime
database connection. Gmail SMTP is not required for Google accounts. Password
signup and resets still need Gmail SMTP. Google accounts must have a verified
email address and accept the current storage policy at registration.

## Configure Google

1. Open Google Cloud Console and select or create the project that owns this
   application's login. Configure Google Auth Platform branding, support email,
   and audience. Use External for public visitors. While the application is in
   Testing, add the people testing sign-in as test users.
2. Create an OAuth client with application type **Web application**. Use only the
   `openid`, `email`, and `profile` identity scopes supplied by the implementation.
3. Add the actual application origin as an authorized JavaScript origin. For
   local academic development this is `http://localhost:3000`.
4. Add this exact authorized redirect URI for local development:
   `http://localhost:3000/api/auth/callback/google`.
   For production add `https://YOUR-FYP-DOMAIN/api/auth/callback/google`, replacing
   the origin with the exact `BETTER_AUTH_URL` origin. Include a separate entry
   for each actual callback origin; paths and trailing slashes must match.
5. Put the OAuth client ID and client secret in the git-ignored `.env.local` as
   `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Add both as server-side hosting
   environment variables for deployment. Never use `NEXT_PUBLIC_` for these
   values, commit them, or put the client secret into frontend code.
6. Restart the frontend or redeploy after changing environment variables.
   Ensure `BETTER_AUTH_URL` matches the canonical origin. Existing additional
   origin settings do not automatically add redirect URIs to Google Console.
7. Before general onboarding, complete the Google audience/publishing steps
   appropriate to the application; Testing access remains limited to test users.

Both credentials are needed to enable the provider. The Google button remains
visible when configuration is missing and explains that sign-in is unavailable.

## Visitor flow

- On `/register`, accept the versioned storage policy and select **Continue with
  Google**. Google supplies the name and verified email. No application password
  or separate verification email is required.
- On `/login`, select **Continue with Google** for an existing Google account.
  First-time visitors are directed to register and accept the storage policy.
- Consent is validated by the server before redirecting, saved in protected OAuth
  state, and checked again when creating a new account. Visitor and consent rows
  are inserted together in one transaction after the auth account commits and
  before a session is issued. Existing-user logins do not create new consent.
- If onboarding storage fails after the auth account has been committed, the
  callback fails without issuing a session and cleans up the newly created
  identity, allowing registration to be retried. If database cleanup itself is
  unavailable or another session was concurrently issued, a later sign-in can
  reach `/account` to explicitly renew storage consent; the public access guard
  still requires it.
- An existing email/password account is never automatically linked to Google,
  including administrator accounts. Use its original login method.
- Signing in never restores withdrawn storage consent or grants administrator
  membership. Google-only visitors can delete their account or withdraw consent
  after a Google sign-in within the last five minutes. Older sessions must sign
  out and sign in again. Password accounts retain password confirmation.

## Validation

Run `npm run test:google-auth` for in-memory database integration tests covering
the real Better Auth state/cookie/callback flow with only the provider transport
mocked. `npm run test:account-confirmation` checks recent Google session and
password confirmation using an isolated database and the real account service.
Run `npm run test:auth`, `npm run test:auth-routes`, `npm run i18n:check`,
and `npm run build` for regression coverage.

After credentials are configured, test a real allowed Google account from a
fresh browser session: consent, signup, callback, account page, sign-out, login,
provider cancellation, and withdrawal followed by repeat login. Verify exact
redirect URIs if Google reports `redirect_uri_mismatch`. No test accounts or
Google credentials are created by the local integration test.
