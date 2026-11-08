import AuthShell from "@/components/auth/AuthShell";
import AuthForm from "@/components/auth/AuthForm";
import { isAdminMfaRequired } from "@/lib/auth/mfa-policy";
export const dynamic = "force-dynamic";
export default function AdminLogin() { return <AuthShell><AuthForm mode="admin-login" adminMfaRequired={isAdminMfaRequired()} /></AuthShell>; }
