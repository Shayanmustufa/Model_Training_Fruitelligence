/** Pure validation shared with tests; callers pass server environment values. */
export function gmailSmtpConfiguration(environment: Record<string, string | undefined>) {
  const user = environment.GMAIL_SMTP_USER?.trim().toLowerCase() ?? "";
  const pass = environment.GMAIL_SMTP_APP_PASSWORD?.replace(/\s/g, "") ?? "";
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(user) || user.length > 254 || !/^[a-zA-Z0-9]{16}$/.test(pass)) {
    throw new Error("Configure GMAIL_SMTP_USER and a 16-letter GMAIL_SMTP_APP_PASSWORD before enabling authentication email.");
  }
  return { user, pass };
}
