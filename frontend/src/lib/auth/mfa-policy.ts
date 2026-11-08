/** MFA is enabled explicitly after the Gmail sender has been configured. */
export function parseAdminMfaRequired(value: string | undefined): boolean {
  if (value === undefined || value === "false") return false;
  if (value === "true") return true;
  throw new Error("ADMIN_MFA_REQUIRED must be either true or false.");
}

export function isAdminMfaRequired(): boolean {
  return parseAdminMfaRequired(process.env.ADMIN_MFA_REQUIRED);
}
