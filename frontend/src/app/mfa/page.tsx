import AuthShell from "@/components/auth/AuthShell";
import MfaPanel from "@/components/auth/MfaPanel";
export const dynamic = "force-dynamic";
export default function Mfa() { return <AuthShell><MfaPanel enrollmentRequired={false} returnTo="/account" /></AuthShell>; }
