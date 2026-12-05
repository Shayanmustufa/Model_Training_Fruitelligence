"use client";

import { useState, type FormEvent } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { SupplyRecord } from "@/lib/operations/supply-view";

type Topic = "stock" | "attention" | "harvest";
type Message = { id: number; from: "user" | "assistant"; text: string };

export default function OperationsAssistant({ records, preview }: { records: SupplyRecord[]; preview: boolean }) {
  const t = useTranslations("supplyViews");
  const format = useFormatter();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [nextId, setNextId] = useState(1);
  function answer(topic: Topic): string {
    if (topic === "stock") return t("stockAnswer", { count: format.number(records.reduce((sum, item) => sum + item.stockGrams, 0) / 1000, { maximumFractionDigits: 3 }) });
    if (topic === "attention") return t("attentionAnswer", { count: format.number(records.filter(item => item.attention).length) });
    const harvested = records.filter(item => !["pending", "declined", "approved", "assigned"].includes(item.stage));
    return harvested.length ? t("harvestAnswer", { count: format.number(harvested.length), ids: harvested.slice(0, 3).map(item => item.id).join(", ") }) : t("noHarvest");
  }
  function send(question: string, topic?: Topic) {
    const text = question.trim();
    if (!text) return;
    const normalized = text.toLowerCase();
    const kind = topic ?? (/(stock|inventory|ذخیرہ|مخزون)/i.test(normalized) ? "stock" : /(review|attention|alert|توجہ|تنبيه)/i.test(normalized) ? "attention" : /(harvest|batch|crop|فصل|حصاد)/i.test(normalized) ? "harvest" : undefined);
    setMessages(current => [...current, { id: nextId, from: "user", text }, { id: nextId + 1, from: "assistant", text: kind ? answer(kind) : t("unsupported") }]);
    setNextId(id => id + 2);
    setDraft("");
  }
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); send(draft); }
  return <section aria-labelledby="operations-assistant-title" className="rounded-xl border border-border bg-surface p-5 text-foreground sm:p-7">
    <h2 id="operations-assistant-title" className="font-display text-2xl font-bold text-primary">{t("assistantTitle")}</h2>
    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-foreground-muted">{t(preview ? "assistantPreviewNotice" : "assistantLiveNotice")}</p>
    <div role="log" aria-label={t("conversation")} aria-live="polite" aria-relevant="additions" className="mt-5 flex min-h-40 max-h-80 flex-col gap-3 overflow-y-auto rounded-xl bg-background-alt p-4">
      {!messages.length && <p className="text-sm text-foreground-muted">{t("assistantWelcome")}</p>}
      {messages.map(message => <p key={message.id} className={`max-w-[90%] break-words rounded-xl p-3 text-sm leading-relaxed ${message.from === "user" ? "self-end bg-primary text-on-primary" : "self-start border border-border bg-surface text-foreground"}`}><span className="sr-only">{t(message.from)}: </span>{message.text}</p>)}
    </div>
    <div className="mt-4 flex flex-wrap gap-2">{(["stock", "attention", "harvest"] as const).map(topic => <button key={topic} type="button" onClick={() => send(t(`${topic}Question`), topic)} className="min-h-11 rounded-lg border border-border bg-background-alt px-3 text-sm font-semibold text-primary focus-ring-custom">{t(`${topic}Question`)}</button>)}</div>
    <form onSubmit={submit} className="mt-4 flex flex-wrap gap-2"><label className="min-w-0 flex-1 text-sm font-semibold">{t("ask")}<input value={draft} onChange={event => setDraft(event.target.value)} maxLength={300} className="mt-2 min-h-11 w-full rounded-lg border border-border bg-surface px-3 font-normal text-foreground focus-ring-custom" /></label><button type="submit" className="min-h-11 self-end rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary focus-ring-custom">{t("send")}</button></form>
  </section>;
}
