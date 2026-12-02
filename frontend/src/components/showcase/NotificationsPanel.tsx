"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Bell, Pause, Play, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { getBatch, notificationScenarios } from "@/lib/showcaseData";

type NotificationScenario = (typeof notificationScenarios)[number];

export default function NotificationsPanel({ active }: { active: boolean }) {
  const t = useTranslations("showcaseNotifications");
  const td = useTranslations("showcaseData");
  const format = useFormatter();
  const [playing, setPlaying] = useState(false);
  const [countdown, setCountdown] = useState(6);
  const [popup, setPopup] = useState<NotificationScenario | null>(null);
  const nextScenario = useRef(0);
  const interval = useRef<ReturnType<typeof setInterval> | null>(null);
  const dismissal = useRef<ReturnType<typeof setTimeout> | null>(null);
  const elapsed = useRef(0);

  const dismiss = useCallback(() => {
    if (dismissal.current !== null) clearTimeout(dismissal.current);
    dismissal.current = null;
    setPopup(null);
  }, []);

  const pause = useCallback(() => {
    if (interval.current !== null) clearInterval(interval.current);
    interval.current = null;
    elapsed.current = 0;
    setPlaying(false);
    setCountdown(6);
    dismiss();
  }, [dismiss]);

  useEffect(() => {
    const onVisibility = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      pause();
    };
  }, [active, pause]);

  const play = () => {
    if (!active || interval.current !== null || document.hidden) return;
    elapsed.current = 0;
    setPlaying(true);
    setCountdown(6);
    interval.current = setInterval(() => {
      elapsed.current += 1;
      if (elapsed.current === 6) {
        elapsed.current = 0;
        const scenario = notificationScenarios[nextScenario.current];
        nextScenario.current = (nextScenario.current + 1) % notificationScenarios.length;
        if (dismissal.current !== null) clearTimeout(dismissal.current);
        setPopup(scenario);
        dismissal.current = setTimeout(() => {
          dismissal.current = null;
          setPopup(null);
        }, 5000);
      }
      setCountdown(6 - elapsed.current);
    }, 1000);
  };

  const details = (scenario: NotificationScenario) => {
    const batch = getBatch(scenario.batchId);
    return t(`scenarios.${scenario.id}.body`, {
      batchId: batch.id,
      fruit: td(`fruits.${batch.fruit}`),
      grade: td("grade", { grade: batch.grade }),
      quantity: td("quantity", { quantity: format.number(batch.stockKg) }),
    });
  };

  return (
    <section className="grid gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]" aria-label={t("title")}>
      <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Bell size={23} aria-hidden="true" /></div>
        <h2 className="font-display text-xl font-semibold text-foreground">{t("title")}</h2>
        <p className="mt-3 text-sm leading-relaxed text-foreground-muted">{t("description")}</p>
        <div className="mt-5 rounded-xl bg-background-alt p-4"><p className="text-sm font-medium text-foreground">{playing ? t("playing") : t("paused")}</p><p className="mt-1 text-sm text-foreground-muted" data-testid="notification-countdown">{t("countdown", { seconds: format.number(countdown) })}</p></div>
        <div className="mt-5 flex flex-wrap gap-2"><Button onClick={playing ? pause : play} iconLeft={playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}>{playing ? t("pause") : t("play")}</Button><Button variant="outline" onClick={() => { pause(); nextScenario.current = 0; }} iconLeft={<RotateCcw size={16} aria-hidden="true" />}>{t("reset")}</Button></div>
        <p className="mt-4 text-xs leading-relaxed text-foreground-muted">{t("timingNote")}</p>
      </div>
      <div className="relative flex min-h-[25rem] min-w-0 flex-col justify-between rounded-2xl border border-dashed border-border bg-background-alt p-5 sm:p-8">
        <div><h3 className="font-semibold text-foreground">{t("previewTitle")}</h3><p className="mt-2 max-w-xl text-sm text-foreground-muted">{t("previewDescription")}</p></div>
        <div aria-live="polite" aria-atomic="true" className="my-6 min-h-36">
          {popup ? <div data-testid="notification-popup" className="relative ms-auto max-w-lg rounded-2xl border border-primary/30 bg-surface p-5 shadow-lg"><div className="flex items-start gap-3"><Bell className="mt-0.5 shrink-0 text-primary" size={20} aria-hidden="true" /><div className="min-w-0 flex-1"><p className="text-xs font-semibold text-primary">{t("sampleLabel")}</p><h4 className="mt-1 font-semibold text-foreground">{t(`scenarios.${popup.id}.title`)}</h4><p className="mt-2 break-words text-sm leading-relaxed text-foreground-muted">{details(popup)}</p></div><button type="button" onClick={dismiss} aria-label={t("dismiss")} className="rounded-lg p-1 text-foreground-muted hover:bg-background-alt focus-visible:outline-2 focus-visible:outline-ring"><X size={18} aria-hidden="true" /></button></div></div> : <p className="rounded-xl border border-border/60 p-5 text-sm text-foreground-muted">{t("waiting")}</p>}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">{notificationScenarios.map((scenario, index) => <div key={scenario.id} className="rounded-xl border border-border bg-surface/60 p-3"><p className="text-xs text-foreground-muted">{t("scenarioNumber", { number: format.number(index + 1) })}</p><p className="mt-1 text-sm font-medium text-foreground">{t(`scenarios.${scenario.id}.title`)}</p><p className="mt-2 font-mono text-xs text-foreground-muted">{scenario.batchId}</p></div>)}</div>
      </div>
    </section>
  );
}
