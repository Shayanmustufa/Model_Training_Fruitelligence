> Archived 2026-11-12. Historical reference only; the [basic accounts plan](../../../../docs/basic-accounts-plan.md) is the new requested direction.

# Google signup restoration: audit and implementation plan

Date: 2026-11-11
Feedback revision: 2026-11-12
Status: Phase 8 local implementation and build complete; see [audit evidence](./google-auth-restoration-audit.md) for checks, remaining Google credentials and release status.

## Intended outcome

Restore optional public registration and login through Google in the academic FYP application. Restore account controls and consent-based account storage. Preserve guest browsing, classification, explicit guest storage, and protected administrator password login with existing session deadlines. Defer Gmail SMTP, public password registration, verification mail, and password-reset flows. Application-managed MFA is excluded from the target flow for both visitors and administrators, per user feedback; retain administrator membership, password, CSRF, throttling, and session protections.

The public entry screen has one disclaimer agreement checkbox and one **Sign in with Google** button. The checkbox starts unchecked and enables the button when ticked. There are no application name/password fields, separate registration step, or application MFA enrollment/challenge. Google supplies the identity and may present its own authentication prompts. After the callback, create a new Google account or sign in the existing Google account automatically. Clearly identify any storage consent included in the disclaimer and link the policy; do not infer consent from the Google button alone. For existing accounts, this entry agreement must not silently renew previously withdrawn health-storage consent; renewal remains an explicit account action.

This plan follows the user's request to revisit the guest-only policy. Update the policy documents and decision log when implementation lands; do not describe this proposed behavior as already deployed.

## Evidence reviewed

| Revision | Use in this work |
|---|---|
| `a7ed9c5` | Original Phase 8 accounts, consent, session guards, and administrator MFA |
| `b97e638` | Account/guest collection integration baseline to inspect during the audit |
| `3770472` | Google onboarding, server-bound consent, account confirmation, and provider integration tests |
| `28dd36d` | Public authentication removal; preserve its administrator and guest privacy protections selectively |

Current policy: [public-access.md](../../../../docs/public-access.md). Historical provider setup: [google-sign-in.md](./google-sign-in.md). Historical account setup: [phase-8-accounts.md](../../../../docs/phase-8-accounts.md).

Initial inspection found reusable logic, not proof of correctness:

- The old provider used explicit registration, verified Google email, server-bound consent state, and disabled account linking.
- Visitor and consent inserts ran after the auth identity transaction; failure triggered compensating identity deletion. Hook ordering, failure cleanup, and concurrent callbacks require close inspection against the installed Better Auth version.
- The old account service required a recent authoritative Google session for deletion and withdrawal. Much of this service still exists, but current guards reject public users.
- The old public-access guard could deny classification on auth/database failure, even with login enforcement off. Do not restore that behavior.
- Current Google/auth test entry points delegate to administrator-only tests. Historical test coverage must be restored and adapted before it can count as signup validation.
- Existing accounts and database tables were preserved. No migration is assumed necessary until schema and runtime-grant inspection confirms that.

## 1. Audit before implementation

Produce a finding list with severity, source location, evidence, proposed correction, and required test. Classify findings as confirmed defects, version-dependent assumptions, or missing evidence. Do not label a historical test as currently passed.

| Audit area | Required checks and pass condition |
|---|---|
| Version compatibility | Inspect installed Better Auth `1.7.18`, its adapter, and local Next.js documentation. Verify actual OAuth hook paths, state APIs, transaction/hook order, and cookie/session behavior before reusing historical code. Compare relevant official security advisories with this exact installed version. |
| Unified Google entry | A user ticks the disclaimer agreement and selects **Sign in with Google**. Validate the agreement server-side and bind its policy version to OAuth state before allowing new-account creation. The same flow creates new accounts or signs in existing Google accounts without a separate registration step. Missing/tampered agreement cannot provision an account. Existing-user login must not recreate or renew withdrawn health-storage consent. Reject unsupported providers and bypasses through direct token endpoints. |
| OAuth integrity | Verify state/cookie binding, replay/expiry rejection, provider identity and verified-email checks, callback error handling, and trusted return URLs. Reject arbitrary origins/open redirects. |
| Provisioning failure | Prove no usable session is issued when required onboarding persistence fails. Examine rollback and cleanup failures, duplicate callbacks, parallel registration, and retry behavior. Never delete an identity concurrently used by a valid session. |
| Identity collisions | A matching email must not auto-link Google to password or administrator accounts. Public Google login cannot grant administrator membership or replace administrator password/membership checks. Define a clear translated collision message. |
| Session boundaries | Separate visitor eligibility from administrator eligibility while retaining administrator eight-hour absolute and thirty-minute idle deadlines, revocation, and disabled-member denial. Do not require application MFA enrollment or challenge. Audit current MFA-dependent guards and the existing optional plugin so password-only administrator login works consistently, including for previously enrolled administrators; do not delete enrolled-factor data as part of this work. Keep pre-restoration visitor sessions rejected; require fresh login without rotating the shared secret or revoking unrelated administrator sessions. |
| Consent and ownership | Inspect storage consent, renewal, withdrawal, retention, and deletion end to end. Signing in alone cannot authorize storage or restore withdrawn consent. Define account-versus-guest cookie precedence and ensure no cross-user reads/writes. Do not silently merge guest history into an account. |
| Guest independence | Guests retain homepage/classifier access when authentication or the database fails. Session-only questionnaire use remains database-independent; persistence failures do not break classification. Keep the saved visitor-login enforcement switch off. |
| Account actions | Restore authenticated summaries and ownership-scoped APIs with CSRF protection. Require recent Google authentication for destructive actions; session refresh must not extend that window. Protect administrator accounts from public deletion. |
| Existing data | Check legacy Google/password accounts, missing visitor rows, expired consent, sessions, FK/cascade behavior, restricted runtime grants, and retention behavior. Do not delete or rewrite existing records as part of setup. |
| Interface | One unchecked disclaimer agreement checkbox and one **Sign in with Google** button cover signup and login; the button is disabled until agreement. No separate registration form or application MFA steps. Account controls, navigation, provider unavailable/cancel/error states, and EN/UR/AR/RTL remain consistent. Public password signup/reset/verification screens and endpoints stay unavailable. |

Primary implementation targets: [auth configuration](../../../../src/lib/auth/config.ts), [server configuration](../../../../src/lib/auth/server.ts), [endpoint policy](../../../../src/lib/auth/endpoints.ts), [access guards](../../../../src/lib/auth/access-core.ts), [account service](../../../../src/lib/auth/account-service.ts), and [collection service](../../../../src/lib/collection/service.ts).

## 2. Google configuration work

1. Inspect whether server-side Google credential variable names are configured locally and in the existing hosting project without printing secret values. Verify the owning Google Cloud project and OAuth client through authorized access. Configuration presence alone does not prove validity.
2. Configure a Web application OAuth client and its branding, audience, support/privacy details, and required testing users. Request only identity scopes: `openid`, `email`, `profile`. Check Google's actual publishing requirements before public release; do not assume sensitive-scope verification is required for this scope set.
3. Configure exact origins and callback URLs:

   | Environment | Origin | Callback |
   |---|---|---|
   | Local FYP | `http://localhost:3000` | `http://localhost:3000/api/auth/callback/google` |
   | Production | `https://fruitelligence.vercel.app` | `https://fruitelligence.vercel.app/api/auth/callback/google` |

   Port 3000 must serve the academic FYP application during local testing. Use the repository launcher with `-Frontend frontend`. Register any different selected port explicitly. Use a stable, explicitly authorized development preview callback; do not allow arbitrary deployment aliases.
4. Store `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` only in ignored local/server hosting configuration. Align `BETTER_AUTH_URL`, provider callback, and trusted origins. Keep preview credentials/data separate from production; use separate OAuth clients where practical.
5. Validate both-present/both-absent credential handling. Missing or invalid Google configuration must give a useful public message without breaking guests or administrator login.
6. Restart/redeploy after configuration and perform a real callback test. If console/hosting access or credentials are unavailable, report that precise dependency; never mark configuration complete from mocked tests.

Google Cloud and hosting console configuration has not been inspected or changed during planning. Connected Drive access does not provide Google Cloud OAuth administration.

## 3. Selective restoration

Use historical files as reference and port reviewed sections into the current tree. Do not revert the removal commit wholesale.

1. Restore Google provider/server wiring and a narrow public auth endpoint policy. Keep administrator password login independent of Google and application MFA. Use the existing optional-MFA configuration to disable its requirement, audit guards for password-only access, and keep unused MFA operations unavailable; do not add MFA implementation work or erase existing factor records. Keep public email signup, reset, verification, account linking, and unsupported auth operations blocked even when called directly.
2. Build one Google entry flow with the disclaimer agreement checkbox and **Sign in with Google** button; reuse reviewed translated copy/components. Route previous registration/login links to this shared experience. Adapt the historical explicit-signup logic so the checked, server-validated agreement permits first-time account creation from this same button. Existing Google accounts sign in without another registration step or implicit storage-consent renewal. Handle legacy password-account collisions without offering an SMTP-dependent recovery flow.
3. Restore account session recognition, account page, consent APIs, withdrawal and deletion with audited ownership and recent-authentication rules.
4. Restore account-aware profile/scan persistence with explicit current consent. Preserve guest-only paths, account/guest isolation, session-only use, and classification behavior when storage/auth is unavailable.
5. Restore and adapt provider/account tests. Keep administrator, guest privacy, deployment guards, retention, and classifier regression coverage.
6. Update application access instructions, environment examples, and current auth/deployment documents. Record the implemented Google-only public-auth and no-application-MFA decisions in the root decision log, superseding conflicting guest-only and MFA requirements. Leave the README and backend untouched.

## 4. Validation and acceptance evidence

- Provider integration: real Better Auth handlers, OAuth state/cookies and isolated database; mock only Google transport. Cover new signup and existing-user login through the same agreed-disclaimer button, missing/tampered agreement rejection, withdrawn-consent preservation, unverified identity, missing configuration, denial, exchange failure, state tampering/expiry/replay, email collision, persistence failure/retry, and concurrent callbacks.
- Account integration: current/stale/withdrawn consent, renewals, five-minute confirmation boundary, session refresh, wrong-owner actions, deletion cascades, administrator protection, and legacy-session rejection.
- HTTP tests: redirects, endpoint allowlist, CSRF, public password-flow denial, Google callbacks, account authorization, guest accessibility, and immutable visitor-login enforcement. Use disposable development fixtures only.
- Regression: administrator password login, eligibility/deadlines/rate limits, no application MFA challenge or enrollment (including previously enrolled administrators), guest explicit storage and deletion, both-cookie behavior, database-independent session-only questionnaire/classifier use, and retention ownership.
- Run relevant existing database/auth/privacy/classification checks after adapting their assertions, translation validation, targeted lint/type checks, and `npm run build` inside the academic frontend. Inspect script contents: test names alone do not prove coverage.
- Live Google test: allowed real account in a fresh normal browser, tick the disclaimer and select **Sign in with Google**, callback/new-account creation, logout and existing-account login through the same screen, cancellation, account controls, withdrawal and repeat login without renewed storage consent. Verify the unchecked button is disabled and an existing password/admin collision is rejected. Repeat the essential flow on the intended deployment origin; mocked provider tests cannot replace this.

Completion requires audit findings resolved or explicitly documented, passing targeted automated checks/build, correct server-only configuration, and a successful real Google flow. Do not report any of these as passed before execution.

## 5. Delivery order and review points

1. Finish the audit and publish the finding/reuse matrix, including installed-version evidence and configuration gaps.
2. Implement one scoped Phase 8 Google-restoration increment covering registration, account/privacy integration, and its regression tests. Build, commit only intended files using the repository phase style, then stop for review.
3. After that review, carry out deployment configuration/release and real-provider verification as a separate deployment increment. Preserve unrelated workspace changes and the independent pitching repository throughout.

Gmail SMTP and public email/password onboarding remain an explicit deferred task. Application-managed MFA is excluded by user request, independently of SMTP. The local restoration now implements this scope; production configuration and release remain separate. See [audit evidence](./google-auth-restoration-audit.md).

## Official references

- [Google web-server OAuth flow](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Google OAuth policies](https://developers.google.com/identity/protocols/oauth2/policies)
- [Better Auth OAuth behavior](https://better-auth.com/docs/concepts/oauth)
- [Better Auth account linking](https://better-auth.com/docs/concepts/users-accounts)

Use current official guidance together with the installed package source; current documentation alone is insufficient evidence for version-specific behavior.
