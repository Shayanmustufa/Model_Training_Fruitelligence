"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, ArrowRight, ArrowLeftRight, Check, Leaf, Users, Trees, ScanLine, Heart, ShieldCheck, Store, Boxes, Truck, ClipboardList, MessageCircle, Receipt, Sprout, Repeat2, Scale, Radio, MapPin, Sparkles, Handshake } from "lucide-react";
import Container from "@/components/layout/Container";
import LanguageSwitcher from "@/components/layout/LanguageSwitcher";
import ThemeToggle from "@/components/layout/ThemeToggle";
import Asset from "@/components/ui/Asset";

const consumerBenefits = [
  { id: "identify", icon: ScanLine }, { id: "guidance", icon: Heart },
  { id: "quality", icon: ShieldCheck }, { id: "connect", icon: Store },
] as const;
const growerBenefits = [
  { id: "harvest", icon: ClipboardList }, { id: "supply", icon: Truck },
  { id: "inventory", icon: Boxes }, { id: "assistant", icon: MessageCircle },
  { id: "pos", icon: Receipt }, { id: "stores", icon: Store },
] as const;
const consumerSteps = ["identify", "review", "discover", "buy"] as const;
const growerSteps = ["harvest", "assess", "store", "publish", "sell", "update"] as const;
const cycleSteps = ["guidance", "discovery", "operations", "return"] as const;
const heading = "font-display text-3xl font-bold leading-tight text-foreground sm:text-4xl";
const eyebrow = "mb-4 text-sm font-semibold tracking-wide text-primary";
const body = "text-base leading-relaxed text-foreground-muted";

export default function Ecosystem({ growerAccess, growerPreview }: { growerAccess: boolean; growerPreview: boolean }) {
  const t = useTranslations("ecosystemPage");
  const images = useTranslations("audienceImages");
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 });

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border bg-surface">
        <Container className="flex flex-wrap items-center justify-between gap-3 py-3">
          <Link href="/" aria-label={t("brandHome")} className="inline-flex min-h-11 items-center gap-2 rounded-lg font-display text-lg font-bold text-primary focus-ring-custom sm:text-2xl">
            <Leaf className="h-5 w-5 shrink-0" aria-hidden="true" />{t("brand")}
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-primary focus-ring-custom">
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />{t("backHome")}
            </Link>
            <LanguageSwitcher /><ThemeToggle />
          </div>
        </Container>
      </header>

      <main id="ecosystem" className="flex-grow">
        <section className="organic-pattern border-b border-border py-14 sm:py-20">
          <Container>
            <div className="max-w-4xl">
              <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-surface px-4 py-2 text-sm font-semibold text-primary"><Sprout className="h-4 w-4" aria-hidden="true" />{t("vision")}</p>
              <h1 className="font-display text-4xl font-bold leading-tight text-foreground sm:text-5xl lg:text-6xl">{t("title")}</h1>
              <p className="mt-6 max-w-3xl text-lg leading-relaxed text-foreground-muted">{t("description")}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#consumers" className="btn-primary inline-flex min-h-11 items-center gap-2 focus-ring-custom">{t("forConsumers")}<ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" /></a>
                <a href="#growers" className="btn-secondary inline-flex min-h-11 items-center gap-2 focus-ring-custom">{t("forGrowers")}<ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" /></a>
              </div>
            </div>
            <figure aria-label={t("diagram.label")} className="mt-12 rounded-3xl border border-border bg-surface p-5 shadow-sm sm:p-8">
              <figcaption className="mb-6 text-sm font-semibold text-foreground-muted">{t("diagram.label")}</figcaption>
              <div className="grid items-stretch gap-3 md:grid-cols-[1fr_auto_1.15fr_auto_1fr]">
                <div className="rounded-2xl bg-background-alt p-6"><Users className="mb-4 h-7 w-7 text-primary" aria-hidden="true" /><h2 className="font-display text-xl font-bold">{t("diagram.consumers.title")}</h2><p className="mt-3 text-sm leading-relaxed text-foreground-muted">{t("diagram.consumers.body")}</p></div>
                <ArrowLeftRight className="h-6 w-6 self-center justify-self-center rotate-90 text-primary md:rotate-0" aria-hidden="true" />
                <div className="rounded-2xl border border-primary/30 bg-primary/10 p-6"><Leaf className="mb-4 h-7 w-7 text-primary" aria-hidden="true" /><h2 className="font-display text-xl font-bold text-primary">{t("diagram.platform.title")}</h2><p className="mt-3 text-sm leading-relaxed text-foreground-muted">{t("diagram.platform.body")}</p></div>
                <ArrowLeftRight className="h-6 w-6 self-center justify-self-center rotate-90 text-primary md:rotate-0" aria-hidden="true" />
                <div className="rounded-2xl bg-background-alt p-6"><Trees className="mb-4 h-7 w-7 text-primary" aria-hidden="true" /><h2 className="font-display text-xl font-bold">{t("diagram.growers.title")}</h2><p className="mt-3 text-sm leading-relaxed text-foreground-muted">{t("diagram.growers.body")}</p></div>
              </div>
            </figure>
          </Container>
        </section>

        <section id="consumers" aria-labelledby="consumer-heading" className="scroll-mt-28 py-16 sm:py-20">
          <Container>
            <div className="grid gap-8 lg:grid-cols-[0.85fr_1.4fr] lg:gap-16">
              <div><p className={eyebrow}>{t("consumers.eyebrow")}</p><h2 id="consumer-heading" className={heading}>{t("consumers.title")}</h2><p className={`mt-5 ${body}`}>{t("consumers.description")}</p></div>
              <div className="grid gap-4 sm:grid-cols-2">
                {consumerBenefits.map(({ id, icon: Icon }) => <article key={id} className="rounded-2xl border border-border bg-surface p-6"><Icon className="mb-5 h-6 w-6 text-primary" aria-hidden="true" /><h3 className="text-lg font-bold">{t(`consumers.benefits.${id}.title`)}</h3><p className="mt-3 text-sm leading-relaxed text-foreground-muted">{t(`consumers.benefits.${id}.body`)}</p></article>)}
              </div>
            </div>
            <div className="mt-10 rounded-2xl bg-background-alt p-6 sm:p-8">
              <h3 className="mb-6 font-display text-xl font-bold">{t("consumers.journeyTitle")}</h3>
              <ol aria-label={t("consumers.journeyTitle")} className="grid gap-6 md:grid-cols-4">
                {consumerSteps.map((id, index) => <li key={id} className="flex items-start gap-3"><span className="font-display text-2xl font-bold text-primary" aria-hidden="true">{number.format(index + 1)}</span><span className="pt-1 text-sm font-semibold leading-relaxed">{t(`consumers.steps.${id}`)}</span></li>)}
              </ol>
            </div>
          </Container>
        </section>

        <section id="growers" aria-labelledby="grower-heading" className="scroll-mt-28 border-y border-border bg-surface py-16 sm:py-20">
          <Container>
            <div className="max-w-3xl"><p className={eyebrow}>{t("growers.eyebrow")}</p><h2 id="grower-heading" className={heading}>{t("growers.title")}</h2><p className={`mt-5 ${body}`}>{t("growers.description")}</p></div>
            <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {growerBenefits.map(({ id, icon: Icon }) => <article key={id} className="border-t border-border pt-6"><Icon className="mb-4 h-6 w-6 text-primary" aria-hidden="true" /><h3 className="text-lg font-bold">{t(`growers.benefits.${id}.title`)}</h3><p className="mt-3 text-sm leading-relaxed text-foreground-muted">{t(`growers.benefits.${id}.body`)}</p></article>)}
            </div>
            <div className="mt-12 rounded-3xl border border-primary/25 bg-primary/5 p-6 sm:p-8">
              <h3 className="font-display text-2xl font-bold">{t("growers.workflowTitle")}</h3>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-foreground-muted">{t("growers.plannedNotice")}</p>
              <ol aria-label={t("growers.workflowTitle")} className="my-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {growerSteps.map((id, index) => <li key={id} className="flex items-start gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-on-primary" aria-hidden="true">{number.format(index + 1)}</span><span className="pt-1.5 text-sm font-semibold leading-relaxed">{t(`growers.steps.${id}`)}</span></li>)}
              </ol>
              <p className="flex items-start gap-3 border-t border-primary/20 pt-5 text-sm leading-relaxed"><Repeat2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{t("growers.inventoryNote")}</p>
            </div>
            <figure className="mx-auto mt-10 max-w-5xl">
              <div className="aspect-video overflow-hidden rounded-2xl bg-background-alt">
                <Asset src="/assets/audiences/flow-960.webp"
                  srcSet="/assets/audiences/flow-480.webp 480w, /assets/audiences/flow-960.webp 960w, /assets/audiences/flow-1440.webp 1440w"
                  sizes="(min-width: 1024px) 960px, 100vw" width={960} height={536}
                  alt={images("flowAlt")} className="h-full w-full object-cover" />
              </div>
              <figcaption className="mt-3 text-sm leading-relaxed text-foreground-muted">{images("flowCaption")}</figcaption>
            </figure>
          </Container>
        </section>

        <section id="connection" aria-labelledby="connection-heading" className="py-16 sm:py-20">
          <Container>
            <div className="max-w-3xl"><p className={eyebrow}>{t("connection.eyebrow")}</p><h2 id="connection-heading" className={heading}>{t("connection.title")}</h2><p className={`mt-5 ${body}`}>{t("connection.description")}</p></div>
            <div className="mt-10 grid gap-5 md:grid-cols-2">
              <div className="rounded-3xl border border-border bg-surface p-6 sm:p-8"><Users className="mb-4 h-7 w-7 text-primary" aria-hidden="true" /><h3 className="mb-6 font-display text-2xl font-bold">{t("connection.consumerTitle")}</h3><ul className="space-y-5">{(["access", "information", "value", "relationship"] as const).map(id => <li key={id} className="flex gap-3 text-sm leading-relaxed"><Check className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{t(`connection.consumerBenefits.${id}`)}</li>)}</ul></div>
              <div className="rounded-3xl border border-primary/20 bg-primary/10 p-6 sm:p-8"><Trees className="mb-4 h-7 w-7 text-primary" aria-hidden="true" /><h3 className="mb-6 font-display text-2xl font-bold">{t("connection.growerTitle")}</h3><ul className="space-y-5">{(["access", "control", "income", "demand"] as const).map(id => <li key={id} className="flex gap-3 text-sm leading-relaxed"><Check className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{t(`connection.growerBenefits.${id}`)}</li>)}</ul></div>
            </div>
            <p className="mt-5 text-sm leading-relaxed text-foreground-muted">{t("connection.servicesNote")}</p>
          </Container>
        </section>

        <section aria-labelledby="cycle-heading" className="border-y border-border bg-background-alt py-14 sm:py-16">
          <Container><div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
            <div><p className={eyebrow}>{t("cycle.eyebrow")}</p><h2 id="cycle-heading" className={heading}>{t("cycle.title")}</h2><p className={`mt-5 ${body}`}>{t("cycle.description")}</p></div>
            <ol className="space-y-4">{cycleSteps.map((id, index) => <li key={id} className="flex items-start gap-4 rounded-2xl border border-border bg-surface p-5"><span className="font-display text-2xl font-bold text-primary" aria-hidden="true">{number.format(index + 1)}</span><span className="flex-grow pt-1 text-sm font-semibold leading-relaxed">{t(`cycle.steps.${id}`)}</span>{index === cycleSteps.length - 1 && <Repeat2 className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />}</li>)}</ol>
          </div></Container>
        </section>

        <section id="revenue" aria-labelledby="revenue-heading" className="py-16 sm:py-20">
          <Container><div className="max-w-3xl"><p className={eyebrow}>{t("revenue.eyebrow")}</p><h2 id="revenue-heading" className={heading}>{t("revenue.title")}</h2><p className={`mt-5 ${body}`}>{t("revenue.description")}</p></div>
            <div className="mt-10 grid gap-5 md:grid-cols-3">{([{ id: "growers", icon: Trees }, { id: "consumers", icon: Sparkles }, { id: "transactions", icon: Handshake }] as const).map(({ id, icon: Icon }) => <article key={id} className="rounded-2xl border border-border bg-surface p-6"><Icon className="mb-5 h-6 w-6 text-primary" aria-hidden="true" /><h3 className="font-display text-xl font-bold">{t(`revenue.cards.${id}.title`)}</h3><p className="mt-4 text-sm leading-relaxed text-foreground-muted">{t(`revenue.cards.${id}.body`)}</p></article>)}</div>
          </Container>
        </section>

        <section aria-labelledby="future-heading" className="pb-16">
          <Container><div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-border bg-background-alt p-6 sm:p-8"><div><h2 id="future-heading" className="font-display text-xl font-bold">{t("future.title")}</h2><p className="mt-2 text-sm text-foreground-muted">{t("future.description")}</p></div><ul className="flex flex-wrap gap-x-6 gap-y-4">{([{ id: "weighing", icon: Scale }, { id: "monitoring", icon: Radio }, { id: "tracking", icon: MapPin }] as const).map(({ id, icon: Icon }) => <li key={id} className="flex items-center gap-2 text-sm"><Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{t(`future.${id}`)}</li>)}</ul></div></Container>
        </section>

        <section aria-labelledby="closing-heading" className="border-t border-border bg-primary/10 py-14 sm:py-16">
          <Container className="text-center"><h2 id="closing-heading" className={heading}>{t("closing.title")}</h2><p className={`mx-auto mt-5 max-w-2xl ${body}`}>{t("closing.description")}</p><div className="mt-8 flex flex-wrap justify-center gap-3"><Link href="/#classifier" className="btn-primary inline-flex min-h-11 items-center gap-2 focus-ring-custom">{t("closing.classifier")}<ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" /></Link><Link href="/showcase#dashboard" className="btn-secondary inline-flex min-h-11 items-center gap-2 focus-ring-custom">{t("closing.showcase")}<ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" /></Link>{growerPreview && <Link href="/operations-preview" className="btn-secondary inline-flex min-h-11 items-center gap-2 focus-ring-custom">{t("closing.preview")}</Link>}{growerAccess && <Link href="/operations" className="btn-secondary inline-flex min-h-11 items-center gap-2 focus-ring-custom">{t("closing.workspace")}</Link>}</div></Container>
        </section>
      </main>
      <footer className="border-t border-border bg-surface py-6"><Container className="flex flex-wrap items-center justify-between gap-3 text-sm text-foreground-muted"><p>{t("footerNote")}</p><Link href="/" className="inline-flex min-h-11 items-center rounded-lg font-semibold text-primary focus-ring-custom">{t("backHome")}</Link></Container></footer>
    </>
  );
}
