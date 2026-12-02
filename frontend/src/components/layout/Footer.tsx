"use client";

import React, { useState } from "react";
import { Leaf, ArrowRight, Github } from "lucide-react";
import { useTranslations } from "next-intl";
import Container from "./Container";

export default function Footer() {
  const t = useTranslations("footer");
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorKey, setErrorKey] = useState<"invalidEmail" | "failed" | "network" | null>(null);

  const handleSubscribe = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isLoading) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorKey("invalidEmail");
      return;
    }
    setIsLoading(true);
    setErrorKey(null);
    try {
      const response = await fetch("/api/subscribe", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (response.ok && data.success) { setSubscribed(true); setEmail(""); }
      else setErrorKey(response.status === 400 ? "invalidEmail" : "failed");
    } catch { setErrorKey("network"); }
    finally { setIsLoading(false); }
  };

  const links = [
    { key: "problem", href: "#problem-statement" }, { key: "audiences", href: "#audiences" },
    { key: "classifier", href: "#classifier" },
    { key: "future", href: "#future-scope" }, { key: "ecosystem", href: "/ecosystem" }, { key: "impact", href: "#impact" }, { key: "about", href: "#about-us" },
  ] as const;

  return (
    <footer className="bg-background-dark text-foreground-dark border-t border-border-dark py-16">
      <Container>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-12">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2 font-display font-bold text-2xl">
              <span className="bg-primary-dark/20 p-1.5 rounded-lg border border-primary-dark/30"><Leaf className="h-6 w-6 text-secondary-dark" aria-hidden="true" /></span>
              <span>{t("brand")}</span>
            </div>
            <p className="font-body text-[15px] text-foreground-dark-muted leading-relaxed">{t("description")}</p>
          </div>
          <div className="flex flex-col gap-4">
            <h4 className="font-display font-semibold text-lg text-secondary-dark">{t("navigation")}</h4>
            <div className="flex flex-col gap-2.5">
              {links.map((link) => <a key={link.key} href={link.href} className="font-body text-sm text-foreground-dark-muted hover:text-secondary-dark transition-colors focus-ring-custom rounded">{t(link.key)}</a>)}
            </div>
          </div>
          <div className="flex flex-col gap-4">
            <h4 className="font-display font-semibold text-lg text-secondary-dark">{t("vision")}</h4>
            <div className="flex flex-col gap-2.5 font-body text-sm text-foreground-dark-muted leading-relaxed">
              <p>{t("visionText")}</p>
            </div>
          </div>
          <div className="flex flex-col gap-4">
            <h4 className="font-display font-semibold text-lg text-secondary-dark">{t("connected")}</h4>
            <p className="font-body text-sm text-foreground-dark-muted leading-relaxed">{t("subscribeText")}</p>
            {subscribed ? <div role="status" className="bg-primary-dark/20 border border-primary-dark/40 rounded-xl p-3.5 text-center text-sm text-secondary-dark">{t("success")}</div> :
              <div className="flex flex-col gap-2">
                <form onSubmit={handleSubscribe} noValidate dir="ltr" aria-busy={isLoading} className="relative flex items-center">
                  <label htmlFor="newsletter-email" className="sr-only">{t("email")}</label>
                  <input id="newsletter-email" type="email" required disabled={isLoading} autoComplete="email" dir="ltr"
                    aria-invalid={errorKey === "invalidEmail"} aria-describedby={errorKey ? "newsletter-error" : undefined}
                    placeholder={t("email")} value={email} onChange={(event) => { setEmail(event.target.value); setErrorKey(null); }}
                    className="w-full bg-background-dark-alt border border-border-dark rounded-xl py-3 ps-4 pe-12 text-sm text-foreground-dark placeholder:text-foreground-dark-muted focus:border-secondary-dark focus:outline-none focus:ring-1 focus:ring-secondary-dark disabled:opacity-60" />
                  <button type="submit" disabled={isLoading} aria-label={isLoading ? t("subscribing") : t("subscribe")}
                    className="absolute end-2 p-2 bg-secondary-dark hover:bg-secondary-dark/95 text-background-dark rounded-lg cursor-pointer transition-colors disabled:opacity-60 focus-ring-custom">
                    <ArrowRight className={`h-4 w-4 rtl:rotate-180 ${isLoading ? "animate-pulse" : ""}`} aria-hidden="true" />
                  </button>
                </form>
                {errorKey && <p id="newsletter-error" role="alert" className="text-xs text-[var(--orchard-danger-on-dark)] font-body">{t(errorKey)}</p>}
              </div>}
          </div>
        </div>
        <hr className="border-border-dark my-10" />
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 font-body text-xs text-foreground-dark-muted">
          <p>{t("copyright", { year: new Date().getFullYear() })}</p>
          <div className="flex flex-wrap justify-center items-center gap-6">
            <a href="#" className="hover:text-secondary-dark focus-ring-custom rounded">{t("privacy")}</a>
            <a href="#" className="hover:text-secondary-dark focus-ring-custom rounded">{t("terms")}</a>
            <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-secondary-dark focus-ring-custom rounded">
              <Github className="h-4 w-4" aria-hidden="true" /><span>{t("github")}</span>
            </a>
          </div>
        </div>
      </Container>
    </footer>
  );
}
