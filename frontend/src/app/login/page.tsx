import AuthShell from "@/components/auth/AuthShell";
import AuthForm from "@/components/auth/AuthForm";

export const dynamic = "force-dynamic";
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = (await searchParams).next;
  return <AuthShell><AuthForm mode="login" returnTo={next === "/" ? "/" : "/account"} /></AuthShell>;
}
