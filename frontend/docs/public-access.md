# Basic accounts and public guest access

Username/password accounts replace public Google authentication for this Phase 8 increment. Production release is a separate increment; see [implementation and verification](./basic-accounts-plan.md).

Guests can browse, classify, and use the questionnaire in session-only mode without an authentication database. The visitor-login switch stays off. Guest and account histories are separate and never merged silently.

`/register` accepts an immutable lowercase username (3?30 letters, numbers or underscores), a 12?128 character password, and an unchecked current storage agreement. Reserved system/administrator usernames are unavailable. The server derives a display name and random internal `.invalid` address to satisfy Better Auth; this address is not a contact address and is excluded from public account responses. Raw email signup, OAuth, linking, verification, recovery and MFA endpoints are disabled.

Registration commits the user, library-hashed credential, visitor and versioned consent atomically. `/login` signs in with username/password without renewing withdrawn or expired consent. Public accounts need no email verification. Better Auth owns password verification and eight-hour, non-refreshing HTTP-only sessions. Registration and login are rate limited; mutations require the configured same origin.

`/account` shows only the signed-in user's saved questionnaire, scan totals, accepted/unrecognized counts, recent activity and paginated manual/upload scans. Automatic live inference is excluded. Current consent is required for saved history; session-only use stores nothing. Inactive visitor data expires after 180 days; the account survives without recreating deleted history or consent.

Account settings support explicit storage renewal, password changes, withdrawal and deletion. Current-password confirmation protects password changes and destructive controls. Password changes revoke other sessions. Withdrawal erases account-linked profile/scans while leaving the account available. Public deletion cannot remove administrator accounts.

Administrators continue through `/admin/login` using their verified email, enabled provisioned membership, and a six-to-nine-dot pattern. The primary pattern can be changed from the protected settings page; a distinct `ADMIN_RECOVERY_PATTERN` remains server-only. Eight-hour absolute and thirty-minute idle deadlines remain. Public signup cannot grant administrator membership. Existing provider rows, legacy users and MFA records are preserved; old public sessions cannot authorize the replacement flow. Google-only accounts receive no automatic password conversion.

There is no self-service forgotten-password flow or operational reset tool in this increment. Administrator-assisted recovery remains unavailable until an ownership-verification process is agreed, audited reset/revocation is implemented, and temporary passwords require replacement. No SMTP or OAuth credentials are required.
