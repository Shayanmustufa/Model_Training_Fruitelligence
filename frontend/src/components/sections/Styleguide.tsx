"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  Badge,
  ProgressBar,
  Skeleton,
  Input,
} from "@/components/ui";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { useTheme } from "@/components/layout/ThemeProvider";
import Container from "@/components/layout/Container";
import { Scan, Sparkles, ShoppingBasket, Sprout } from "lucide-react";

/**
 * Styleguide
 *
 * Living reference for the Fruitelligence design system:
 * tokens, components, both themes, and a live theme toggle.
 */

const COLOR_SWATCHES: { name: string; bg: string; text: string }[] = [
  { name: "background", bg: "bg-background-light", text: "text-foreground" },
  { name: "surface", bg: "bg-surface", text: "text-foreground" },
  { name: "surface-muted", bg: "bg-background-alt", text: "text-foreground" },
  { name: "primary", bg: "bg-primary", text: "text-on-primary" },
  { name: "secondary", bg: "bg-secondary", text: "text-foreground" },
  { name: "accent", bg: "bg-accent", text: "text-background-dark" },
  { name: "destructive", bg: "bg-destructive", text: "text-white" },
  { name: "success", bg: "bg-success", text: "text-white" },
  { name: "border", bg: "bg-border", text: "text-foreground" },
];

const FRESHNESS_SWATCHES: { name: string; bg: string }[] = [
  { name: "fresh", bg: "bg-fresh" },
  { name: "ripening", bg: "bg-ripening" },
  { name: "near-spoilage", bg: "bg-near-spoilage" },
  { name: "rotten", bg: "bg-rotten" },
];

const PROBABILITIES: { label: string; value: number }[] = [
  { label: "rabbi", value: 96.2 },
  { label: "sagai", value: 2.1 },
  { label: "zahedi", value: 0.9 },
  { label: "ajwa", value: 0.6 },
  { label: "mazafati", value: 0.2 },
];

export default function Styleguide() {
  const t = useTranslations("styleguide");
  const { theme } = useTheme();
  const [sampleEmail, setSampleEmail] = React.useState("farmer@orchard.pk");

  return (
    <div className="min-h-screen bg-background-light text-foreground">
      {/* Top bar */}
      <header className="sticky top-0 z-40 bg-background-light/85 backdrop-blur-md border-b border-border/20 py-3">
        <Container className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-display font-bold text-lg text-primary">
            <Sprout className="h-5 w-5" />
            <span>{t("title")}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-body text-xs text-foreground-muted">
              {t("theme")} <span className="font-bold text-primary">{theme}</span>
            </span>
            <ThemeToggle />
          </div>
        </Container>
      </header>

      <main className="py-12">
        <Container className="flex flex-col gap-14">
          {/* ── Colors ───────────────────────────────────── */}
          <section>
            <h2 className="font-display font-bold text-2xl text-primary mb-1">
              {t("colors")}
            </h2>
            <p className="font-body text-sm text-foreground-muted mb-5">
              {t.rich("colorsDescription", { path: () => <code className="text-accent-deep" dir="ltr">src/theme/tokens.css</code> })}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {COLOR_SWATCHES.map((s) => (
                <div
                  key={s.name}
                  className={`rounded-xl border border-border/40 p-4 ${s.bg}`}
                >
                  <p className={`font-body text-xs font-bold ${s.text}`}>{s.name}</p>
                </div>
              ))}
            </div>
            <h3 className="font-display font-semibold text-base text-primary mt-6 mb-3">
              {t("freshness")}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {FRESHNESS_SWATCHES.map((s) => (
                <div
                  key={s.name}
                  className={`rounded-xl border border-border/40 p-4 ${s.bg} text-white font-body text-xs font-bold`}
                >
                  {s.name}
                </div>
              ))}
            </div>
          </section>

          {/* ── Typography ───────────────────────────────── */}
          <section>
            <h2 className="font-display font-bold text-2xl text-primary mb-5">
              {t("typography")}
            </h2>
            <Card variant="surface" className="space-y-4">
              <p className="font-display font-bold text-4xl text-primary leading-tight">
                {t("display")}
              </p>
              <p className="font-display font-semibold text-2xl text-foreground">
                {t("heading")}
              </p>
              <p className="font-body text-base text-foreground">
                {t("body")}
              </p>
              <p className="font-body text-sm text-foreground-muted">
                {t("mutedText")}
              </p>
            </Card>
          </section>

          {/* ── Buttons ──────────────────────────────────── */}
          <section>
            <h2 className="font-display font-bold text-2xl text-primary mb-5">
              {t("button")}
            </h2>
            <Card variant="surface" className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" iconLeft={<Scan className="h-4 w-4" />}>
                  {t("classify")}
                </Button>
                <Button variant="secondary">{t("browse")}</Button>
                <Button variant="outline">{t("marketData")}</Button>
                <Button variant="ghost">{t("learn")}</Button>
                <Button variant="destructive">{t("remove")}</Button>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button size="sm" variant="primary">{t("small")}</Button>
                <Button size="md" variant="primary">{t("medium")}</Button>
                <Button size="lg" variant="primary" iconRight={<Sparkles className="h-4 w-4" />}>
                  {t("large")}
                </Button>
                <Button variant="primary" loading>
                  {t("classifying")}
                </Button>
                <Button variant="primary" disabled>
                  {t("disabled")}
                </Button>
              </div>
            </Card>
          </section>

          {/* ── Badges ───────────────────────────────────── */}
          <section>
            <h2 className="font-display font-bold text-2xl text-primary mb-5">
              {t("badge")}
            </h2>
            <Card variant="surface" className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <Badge variant="default">{t("default")}</Badge>
                <Badge variant="outline">{t("outline")}</Badge>
                <Badge variant="solid">{t("solid")}</Badge>
                <Badge variant="success" dot>{t("beneficial")}</Badge>
                <Badge variant="destructive" dot>{t("lessFavorable")}</Badge>
                <Badge variant="warning" dot>{t("mixed")}</Badge>
                <Badge variant="local">{t("balochistan")}</Badge>
                <Badge variant="imported">{t("imported")}</Badge>
              </div>
              <p className="font-body text-xs font-bold uppercase tracking-widest text-accent-deep">
                {t("freshnessVariants")}
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <Badge variant="fresh">{t("fresh")}</Badge>
                <Badge variant="ripening">{t("ripening")}</Badge>
                <Badge variant="near-spoilage">{t("nearSpoilage")}</Badge>
                <Badge variant="rotten">{t("rotten")}</Badge>
              </div>
            </Card>
          </section>

          {/* ── ProgressBar ──────────────────────────────── */}
          <section>
            <h2 className="font-display font-bold text-2xl text-primary mb-5">
              {t("progressBar")}
            </h2>
            <Card variant="surface" className="space-y-5">
              <div>
                <p className="font-body text-xs text-foreground-muted mb-2">
                  {t("confidence")}
                </p>
                <ProgressBar value={96.2} variant="primary" label={t("rabbi")} showValue />
              </div>
              <div>
                <p className="font-body text-xs text-foreground-muted mb-2">
                  {t("probabilities")}
                </p>
                <div className="space-y-2.5">
                  {PROBABILITIES.map((p) => (
                    <ProgressBar
                      key={p.label}
                      value={p.value}
                      variant="accent"
                      label={t(p.label)}
                      showValue
                      height="h-1.5"
                    />
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <ProgressBar value={80} variant="success" label={t("success")} showValue />
                <ProgressBar value={45} variant="warning" label={t("warning")} showValue />
                <ProgressBar value={25} variant="destructive" label={t("destructive")} showValue />
              </div>
            </Card>
          </section>

          {/* ── Inputs ───────────────────────────────────── */}
          <section>
            <h2 className="font-display font-bold text-2xl text-primary mb-5">
              {t("input")}
            </h2>
            <Card variant="surface" className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Input
                label={t("emailLabel")}
                type="email"
                placeholder={t("emailPlaceholder")}
                value={sampleEmail}
                onChange={(e) => setSampleEmail(e.target.value)}
                description={t("emailDescription")}
              />
              <Input
                label={t("search")}
                placeholder={t("searchPlaceholder")}
                icon={<Scan className="h-4 w-4" />}
                error={t("searchError")}
              />
              <Input label={t("disabled")} placeholder={t("notEditable")} disabled />
              <Input label={t("largeSize")} size="lg" placeholder={t("largerInput")} />
            </Card>
          </section>

          {/* ── Cards ────────────────────────────────────── */}
          <section>
            <h2 className="font-display font-bold text-2xl text-primary mb-5">
              {t("card")}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <Card variant="surface" hover>
                <CardHeader>
                  <CardTitle>{t("rabbi")}</CardTitle>
                  <CardDescription>{t("region")}</CardDescription>
                </CardHeader>
                <CardContent>
                  <Badge variant="local">{t("local")}</Badge>
                  <p className="font-body text-sm text-foreground-muted">
                    {t("texture")}
                  </p>
                </CardContent>
                <CardFooter>
                  <span className="font-body text-sm font-bold text-accent-deep">
                    {t("price")}
                  </span>
                  <Button size="sm" variant="outline" className="ms-auto">
                    {t("details")}
                  </Button>
                </CardFooter>
              </Card>
              <Card variant="muted" hover>
                <CardHeader>
                  <CardTitle>{t("mutedSurface")}</CardTitle>
                  <CardDescription>bg-background-alt</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="font-body text-sm text-foreground-muted">
                    {t("secondaryPanels")}
                  </p>
                </CardContent>
              </Card>
              <Card variant="dark" hover>
                <CardHeader>
                  <CardTitle className="text-foreground-dark">{t("darkSurface")}</CardTitle>
                  <CardDescription className="text-foreground-dark-muted">
                    bg-surface-dark
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="mb-2">
                    <Badge variant="fresh">{t("fresh")}</Badge>
                  </div>
                  <p className="font-body text-sm text-foreground-dark-muted">
                    {t("darkCards")}
                  </p>
                </CardContent>
              </Card>
            </div>
          </section>

          {/* ── Skeletons (loading states) ───────────────── */}
          <section>
            <h2 className="font-display font-bold text-2xl text-primary mb-5">
              {t("skeleton")}
            </h2>
            <Card variant="surface" className="max-w-md">
              <div className="flex items-center gap-4">
                <Skeleton width="w-16" height="h-16" rounded="full" />
                <div className="flex-1 space-y-2">
                  <Skeleton height="h-4" width="w-2/3" />
                  <Skeleton height="h-3" width="w-1/2" />
                </div>
              </div>
              <div className="mt-4 space-y-2">
                <Skeleton height="h-3" />
                <Skeleton height="h-3" width="w-5/6" />
                <Skeleton height="h-3" width="w-4/6" />
              </div>
              <div className="mt-4 pt-4 border-t border-border/40">
                <Button
                  size="sm"
                  variant="secondary"
                  iconLeft={<ShoppingBasket className="h-4 w-4" />}
                >
                  {t("marketplace")}
                </Button>
              </div>
            </Card>
          </section>

          {/* ── Theme note ───────────────────────────────── */}
          <section className="pb-8">
            <Card variant="glass" className="max-w-2xl">
              <p className="font-body text-sm text-foreground leading-relaxed">
                {t.rich("themeDescription", {
                  strong: (chunks) => <span className="font-bold text-primary">{chunks}</span>,
                  attribute: (chunks) => <code className="text-accent-deep" dir="ltr">{chunks}</code>,
                  element: () => <code className="text-accent-deep" dir="ltr">&lt;html&gt;</code>,
                  path: (chunks) => <code className="text-accent-deep" dir="ltr">{chunks}</code>,
                })}
              </p>
            </Card>
          </section>
        </Container>
      </main>
    </div>
  );
}