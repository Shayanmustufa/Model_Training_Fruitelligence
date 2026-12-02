import Link from "next/link";
import { Leaf, ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import LanguageSwitcher from "@/components/layout/LanguageSwitcher";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

export default async function AuthShell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  const t = await getTranslations("auth");
  return (
    <div className="min-h-screen bg-background-light text-foreground" data-ui>
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-6 sm:px-8">
        <Link href="/" className="focus-ring-custom flex items-center gap-2 text-lg font-semibold text-primary"><Leaf aria-hidden="true" className="size-6" />{t("brand")}</Link>
        <div className="flex items-center gap-2"><Link href="/" className="focus-ring-custom flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-primary"><ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" /><span className="hidden sm:inline">{t("backHome")}</span></Link><ThemeToggle /><LanguageSwitcher /></div>
      </header>
      <main id="main-content" className={`mx-auto w-full px-5 pb-16 pt-6 sm:px-8 sm:pt-12 ${wide ? "max-w-5xl" : "max-w-xl"}`}>{children}</main>
    </div>
  );
}
