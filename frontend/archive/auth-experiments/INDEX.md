# Archived authentication experiments

Archived 2026-11-12 at the user's request. These materials are historical, not
active setup instructions. See the [basic accounts plan](../../docs/basic-accounts-plan.md).

| Original file | Archived material | Reason |
|---|---|---|
| `src/lib/auth/email.ts` | [SMTP sender](./smtp/email.ts.txt) | No active imports; SMTP is out of the new account scope |
| `src/lib/auth/email-config.ts` | [SMTP validation](./smtp/email-config.ts.txt) | Used only by the archived SMTP sender |
| `docs/google-sign-in.md` | [Google setup](./google/docs/google-sign-in.md) | Superseded setup direction |
| `docs/google-auth-restoration-audit-plan.md` | [Google restoration plan](./google/docs/google-auth-restoration-audit-plan.md) | Historical implementation plan |
| `docs/google-auth-restoration-audit.md` | [Google audit evidence](./google/docs/google-auth-restoration-audit.md) | Preserve earlier validation and findings |

Source modules use `.ts.txt` so TypeScript does not compile archived code.
The [manifest](./manifest.json) records original and archived SHA-256 digests.
Archived document links/status notices are adjusted for their new location.
No credentials, environment files, database rows or real user data were moved.

The Google form and provider test have been replaced by username/password accounts
and archived as inert sources. The unused MFA panel is also archived; application
MFA is excluded. Shared administrator/session/consent code remains active.

| Original UI | Archived material |
|---|---|
| `src/components/auth/GoogleAuthForm.tsx` | [Google form](./google/GoogleAuthForm.tsx.txt) |
| `src/components/auth/MfaPanel.tsx` | [MFA panel](./mfa/MfaPanel.tsx.txt) |

Provider integration tests are preserved in [the historical test source](./google/test-google-auth.ts.txt); the active replacement is `scripts/test-basic-auth.ts`.
