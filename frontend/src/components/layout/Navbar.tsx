"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Menu, X, Leaf, Home, CircleAlert, Users, ScanLine, Sparkles, Target, Info, Network, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Container from "./Container";
import ThemeToggle from "./ThemeToggle";
import LanguageSwitcher from "./LanguageSwitcher";
import { useLiveDemo } from "./LiveDemoLayout";
import AuthNavLink from "@/components/auth/AuthNavLink";

interface NavbarProps { navLinks?: { name: string; href: string }[] }
const navigation = [
  ["home", "#hero"], ["problem", "#problem-statement"], ["audiences", "#audiences"], ["classifier", "#classifier"],
  ["future", "#future-scope"], ["ecosystem", "/ecosystem"], ["impact", "#impact"], ["about", "#about-us"],
] as const;
const navigationIcons: Record<string, LucideIcon> = {
  "#hero": Home,
  "#problem-statement": CircleAlert,
  "#audiences": Users,
  "#classifier": ScanLine,
  "#future-scope": Sparkles,
  "/ecosystem": Network,
  "#impact": Target,
  "#about-us": Info,
};

export default function Navbar({ navLinks }: NavbarProps) {
  const t = useTranslations("navbar");
  const access = useTranslations("platformAccess");
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState("");
  const { isLiveDemo } = useLiveDemo();
  const links = useMemo(() => navLinks ?? navigation.map(([key, href]) => ({ name: t(key), href })), [navLinks, t]);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
      let active = "";
      for (const link of links) {
        if (!link.href.startsWith("#")) continue;
        const element = document.getElementById(link.href.substring(1));
        if (element && element.getBoundingClientRect().top <= 120) active = link.href;
      }
      setActiveSection(active);
    };
    const handleEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setIsOpen(false); };
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("keydown", handleEscape);
    handleScroll();
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [links]);

  const handleLinkClick = (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    setIsOpen(false);
    if (!href.startsWith("#") || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const element = document.getElementById(href.substring(1));
    if (!element) return;
    event.preventDefault();
    window.scrollTo({ top: element.getBoundingClientRect().top + window.scrollY - 90,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    setActiveSection(href);
  };

  if (isLiveDemo) {
    return (
      <><a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-surface focus:p-3 focus:text-primary">{access("skip")}</a><nav aria-label={t("label")} className="fixed inset-y-0 start-0 z-50 hidden w-20 flex-col items-center gap-5 border-e border-border/20 bg-background-light py-5 shadow-sm lg:flex">
        <a href="#hero" onClick={(event) => handleLinkClick(event, "#hero")} aria-label={t("brand")}
          className="rounded-xl bg-primary/10 p-2.5 text-primary hover:bg-primary/20 focus-ring-custom">
          <Leaf className="h-6 w-6" aria-hidden="true" />
        </a>
        <div className="flex min-h-0 w-full flex-1 flex-col gap-1 overflow-y-auto px-3">
          {links.map((link) => {
            const Icon = navigationIcons[link.href] ?? ScanLine;
            return <a key={link.href} href={link.href} onClick={(event) => handleLinkClick(event, link.href)}
              title={link.name} aria-label={link.name} aria-current={activeSection === link.href ? "location" : undefined}
              className={`flex min-h-11 items-center justify-center rounded-xl transition-colors focus-ring-custom ${activeSection === link.href ? "bg-accent/15 text-accent-deep" : "text-foreground-muted hover:bg-primary/10 hover:text-primary"}`}>
              <Icon className="h-5 w-5" aria-hidden="true" />
            </a>;
          })}
        </div>
        <div className="flex flex-col gap-2">
          <AuthNavLink compact />
          <LanguageSwitcher compact />
          <ThemeToggle />
        </div>
      </nav></>
    );
  }

  return (
    <><a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-surface focus:p-3 focus:text-primary">{access("skip")}</a><nav aria-label={t("label")} className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${scrolled || isOpen
      ? "bg-background-light/95 backdrop-blur-md border-b border-border shadow-sm py-3"
      : "bg-background-light/85 backdrop-blur-sm py-5"}`}>
      <Container className="xl:max-w-[1400px]">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <a href="#hero" onClick={(event) => handleLinkClick(event, "#hero")}
            className="flex min-w-0 items-center gap-1.5 text-primary font-display font-bold text-base md:text-2xl focus-ring-custom rounded-lg">
            <span className="hidden sm:block bg-primary/10 p-1.5 rounded-lg"><Leaf className="h-5 w-5" aria-hidden="true" /></span>
            <span>{t("brand")}</span>
          </a>
          <div className="hidden xl:flex items-center gap-0">
            {links.map((link) => <a key={link.href} href={link.href} onClick={(event) => handleLinkClick(event, link.href)}
              aria-current={activeSection === link.href ? "location" : undefined}
              className={`font-body font-medium text-[13px] px-2 py-2 whitespace-nowrap rounded-lg transition-colors focus-ring-custom ${activeSection === link.href ? "text-accent-deep font-semibold" : "text-primary hover:bg-primary/10"}`}>
              {link.name}
            </a>)}
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
            <AuthNavLink compact />
            <LanguageSwitcher compact />
            <ThemeToggle />
            <button type="button" onClick={() => setIsOpen(!isOpen)} aria-label={isOpen ? t("close") : t("open")}
              aria-expanded={isOpen} aria-controls="mobile-navigation"
              className="xl:hidden h-10 w-10 flex items-center justify-center text-primary cursor-pointer focus-ring-custom rounded-lg hover:bg-primary/10">
              {isOpen ? <X className="h-6 w-6" aria-hidden="true" /> : <Menu className="h-6 w-6" aria-hidden="true" />}
            </button>
          </div>
        </div>
        {isOpen && <div id="mobile-navigation" className="xl:hidden absolute top-full inset-x-0 max-h-[75dvh] overflow-y-auto bg-background-light/95 backdrop-blur-lg border-b border-border shadow-md py-4 px-4 flex flex-col gap-1">
          {links.map((link) => <a key={link.href} href={link.href} onClick={(event) => handleLinkClick(event, link.href)}
            aria-current={activeSection === link.href ? "location" : undefined}
            className={`font-body font-medium text-base py-2.5 px-4 rounded-xl focus-ring-custom ${activeSection === link.href ? "bg-accent/10 text-accent-deep" : "text-primary hover:bg-primary/10"}`}>
            {link.name}
          </a>)}
          <AuthNavLink />
        </div>}
      </Container>
    </nav></>
  );
}
