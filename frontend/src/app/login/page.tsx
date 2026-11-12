import AuthShell from "@/components/auth/AuthShell";
import BasicAuthForm from "@/components/auth/BasicAuthForm";
import { safeReturnPath } from "@/lib/auth/policy";

export const dynamic = "force-dynamic";
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; returnTo?: string; error?: string }> }) {
  const { next, returnTo, error } = await searchParams;
  return <AuthShell><BasicAuthForm initialError={error} returnTo={safeReturnPath(returnTo ?? next, "/account")} /></AuthShell>;
}
