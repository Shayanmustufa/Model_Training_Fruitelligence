import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import AuthShell from "@/components/auth/AuthShell";
import { getAdminAccess } from "./access";
import { AccessError } from "./policy";

export async function adminPageAccess(): Promise<React.ReactNode | null> {
  return (await adminPageContext()).denied;
}

/** Only the verified server identity may select an administrator's local draft. */
export async function adminPageContext(): Promise<{ denied: React.ReactNode | null; ownerId: string | null }> {
  try {
    const access = await getAdminAccess(await headers());
    return { denied: null, ownerId: access.session.user.id };
  }
  catch (error) {
    if (error instanceof AccessError) {
      if (error.code === "UNAUTHENTICATED") redirect("/admin/login");
      if (error.code === "MFA_REQUIRED") redirect("/admin/mfa");
    }
    const t = await getTranslations("auth");
    return { ownerId: null, denied: <AuthShell><p role="alert">{t(error instanceof AccessError && error.code === "ADMIN_FORBIDDEN" ? "errors.forbidden" : "errors.network")}</p></AuthShell> };
  }
}
