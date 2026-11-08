import AuthShell from "@/components/auth/AuthShell";
import AuthForm from "@/components/auth/AuthForm";
export default async function ResetPassword({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams;
  return <AuthShell><AuthForm mode="reset" token={token} initialError={error} /></AuthShell>;
}
