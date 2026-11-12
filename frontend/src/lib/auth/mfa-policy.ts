/** Application-managed MFA is excluded by the approved restoration plan.
 * Keep these exports for existing callers; legacy environment flags cannot
 * re-enable an unreviewed authentication flow or erase enrolled factors. */
export function parseAdminMfaRequired(value: string | undefined): boolean {
  void value;
  return false;
}
export function isAdminMfaRequired(): boolean { return false; }
