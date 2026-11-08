import AuthShell from "@/components/auth/AuthShell";
import AuthForm from "@/components/auth/AuthForm";
export const dynamic = "force-dynamic";
export default function AdminLogin() { return <AuthShell><AuthForm mode="admin-login" /></AuthShell>; }
