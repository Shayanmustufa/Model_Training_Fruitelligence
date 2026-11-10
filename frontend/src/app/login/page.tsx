import AuthShell from "@/components/auth/AuthShell";
import AuthForm from "@/components/auth/AuthForm";

export const dynamic = "force-dynamic";
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return <AuthShell><AuthForm mode="login" initialError={error} returnTo={next === "/" ? "/" : "/account"} /></AuthShell>;
}
