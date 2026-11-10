import AuthShell from "@/components/auth/AuthShell";
import AuthForm from "@/components/auth/AuthForm";
export const dynamic = "force-dynamic";
export default async function Register({ searchParams }: { searchParams: Promise<{ error?: string }> }) { const { error } = await searchParams; return <AuthShell><AuthForm mode="register" initialError={error} /></AuthShell>; }
