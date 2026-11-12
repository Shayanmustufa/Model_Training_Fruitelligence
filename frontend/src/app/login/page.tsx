import AuthShell from "@/components/auth/AuthShell";
import GoogleAuthForm from "@/components/auth/GoogleAuthForm";
import { safeReturnPath } from "@/lib/auth/policy";

export const dynamic = "force-dynamic";
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; returnTo?: string; error?: string }> }) {
  const { next, returnTo, error } = await searchParams;
  const configured = Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
  return <AuthShell><GoogleAuthForm configured={configured} initialError={error} returnTo={safeReturnPath(returnTo ?? next, "/account")} /></AuthShell>;
}
