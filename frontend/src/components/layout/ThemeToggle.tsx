"use client";

import { Sun, Moon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "./ThemeProvider";
import { cn } from "@/lib/utils";

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const t = useTranslations("theme");
  const isDark = theme === "orchard-dark";
  return (
    <button type="button" onClick={toggle} aria-label={t("toggle")} aria-pressed={isDark}
      title={isDark ? t("light") : t("dark")}
      className={cn("inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-foreground hover:bg-background-alt transition-colors focus-ring-custom cursor-pointer", className)}>
      {isDark ? <Sun className="h-[18px] w-[18px] text-accent" aria-hidden="true" /> : <Moon className="h-[18px] w-[18px] text-primary" aria-hidden="true" />}
    </button>
  );
}

export default ThemeToggle;
