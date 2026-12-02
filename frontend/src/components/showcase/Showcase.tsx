"use client";

import { useRef, useSyncExternalStore, type KeyboardEvent } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Bell, Leaf, MessageCircle, Trees } from "lucide-react";
import Container from "@/components/layout/Container";
import LanguageSwitcher from "@/components/layout/LanguageSwitcher";
import ThemeToggle from "@/components/layout/ThemeToggle";
import { Badge } from "@/components/ui/Badge";
import OrchardDashboard from "./OrchardDashboard";
import FarmerAssistant from "./FarmerAssistant";
import NotificationsPanel from "./NotificationsPanel";

const tabs = [
  { id: "dashboard", icon: Trees },
  { id: "assistant", icon: MessageCircle },
  { id: "notifications", icon: Bell },
] as const;
type TabId = (typeof tabs)[number]["id"];

function readTab(): TabId {
  const hash = window.location.hash.slice(1);
  return tabs.find((tab) => tab.id === hash)?.id ?? "dashboard";
}

function subscribeToLocation(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

export default function Showcase() {
  const t = useTranslations("showcasePage");
  const locale = useLocale();
  const active = useSyncExternalStore(subscribeToLocation, readTab, () => "dashboard" as TabId);
  const tabRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});

  function activate(id: TabId, focus = false) {
    if (window.location.hash !== `#${id}`) {
      window.history.pushState(null, "", `#${id}`);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    }
    if (focus) tabRefs.current[id]?.focus();
  }

  function navigateTabs(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    const rtl = locale !== "en";
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else if (event.key === "ArrowRight") next = (index + (rtl ? -1 : 1) + tabs.length) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index + (rtl ? 1 : -1) + tabs.length) % tabs.length;
    else return;
    event.preventDefault();
    activate(tabs[next].id, true);
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border bg-surface">
        <Container className="flex flex-wrap items-center justify-between gap-x-3 gap-y-3 py-4">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-lg font-display text-lg font-bold text-primary focus-ring-custom sm:text-2xl" aria-label={t("brandHome")}>
            <Leaf className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{t("brand")}</span>
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
          <div className="basis-full">
            <Badge variant="outline" className="whitespace-normal leading-relaxed">{t("demonstration")}</Badge>
          </div>
        </Container>
      </header>
      <main id="showcase" className="flex-grow py-8 sm:py-12">
        <Container>
          <div className="mb-8 max-w-3xl">
            <Link href="/" className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-primary focus-ring-custom">
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              {t("backHome")}
            </Link>
            <h1 className="mb-4 font-display text-3xl font-bold text-primary sm:text-4xl lg:text-5xl">{t("title")}</h1>
            <p className="font-body leading-relaxed text-foreground-muted">{t("description")}</p>
          </div>
          <div role="tablist" aria-label={t("tabList")} className="mb-7 grid grid-cols-3 gap-1 rounded-2xl border border-border bg-surface p-1.5 sm:gap-2">
            {tabs.map(({ id, icon: Icon }, index) => (
              <button key={id} ref={(element) => { tabRefs.current[id] = element; }} type="button" role="tab"
                id={`tab-${id}`} aria-controls={`panel-${id}`} aria-selected={active === id}
                tabIndex={active === id ? 0 : -1} onClick={() => activate(id)} onKeyDown={(event) => navigateTabs(event, index)}
                className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-3 text-center text-xs font-semibold leading-relaxed transition-colors focus-ring-custom sm:flex-row sm:gap-2 sm:px-4 sm:text-sm ${active === id ? "bg-primary text-on-primary shadow-sm" : "text-foreground-muted hover:bg-background-alt hover:text-primary"}`}>
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="break-words">{t(`tabs.${id}`)}</span>
              </button>
            ))}
          </div>
          <section role="tabpanel" id="panel-dashboard" aria-labelledby="tab-dashboard" hidden={active !== "dashboard"} tabIndex={0} className="rounded-xl focus-ring-custom">
            <OrchardDashboard active={active === "dashboard"} />
          </section>
          <section role="tabpanel" id="panel-assistant" aria-labelledby="tab-assistant" hidden={active !== "assistant"} tabIndex={0} className="rounded-xl focus-ring-custom">
            <FarmerAssistant active={active === "assistant"} />
          </section>
          <section role="tabpanel" id="panel-notifications" aria-labelledby="tab-notifications" hidden={active !== "notifications"} tabIndex={0} className="rounded-xl focus-ring-custom">
            <NotificationsPanel active={active === "notifications"} />
          </section>
        </Container>
      </main>
      <footer className="border-t border-border bg-surface py-6">
        <Container className="flex flex-wrap items-center justify-between gap-3 text-sm text-foreground-muted">
          <p>{t("footerNote")}</p>
          <Link href="/" className="inline-flex min-h-11 items-center rounded-lg font-semibold text-primary focus-ring-custom">{t("backHome")}</Link>
        </Container>
      </footer>
    </>
  );
}
