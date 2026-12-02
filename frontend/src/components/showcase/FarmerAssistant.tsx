"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { MessageCircle, Mic, RotateCcw, Send, Sprout } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { conversationScenarios, getBatch } from "@/lib/showcaseData";

type ScenarioId = (typeof conversationScenarios)[number]["id"];
type Message = {
  id: number;
  role: "assistant" | "user";
  key?: string;
  scenarioId?: ScenarioId;
  text?: string;
};

export default function FarmerAssistant({ active }: { active: boolean }) {
  const t = useTranslations("showcaseAssistant");
  const td = useTranslations("showcaseData");
  const format = useFormatter();
  const [messages, setMessages] = useState<Message[]>([{ id: 0, role: "assistant", key: "welcome" }]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [lastScenario, setLastScenario] = useState<ScenarioId | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const working = useRef(false);
  const nextId = useRef(1);
  const transcript = useRef<HTMLDivElement>(null);

  const cancelPending = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    working.current = false;
    setBusy(false);
    setListening(false);
  }, []);

  useEffect(() => {
    const onVisibility = () => { if (document.hidden) cancelPending(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      cancelPending();
    };
  }, [active, cancelPending]);

  useEffect(() => {
    if (active && transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [messages, busy, active]);

  const append = (message: Omit<Message, "id">) => {
    const id = nextId.current++;
    setMessages((current) => [...current, { ...message, id }]);
  };

  const finishReply = (scenarioId?: ScenarioId) => {
    timers.current.push(setTimeout(() => {
      append({ role: "assistant", key: scenarioId ? `replies.${scenarioId}` : "unsupported", scenarioId });
      working.current = false;
      setBusy(false);
    }, 600));
  };

  const runScenario = (scenarioId: ScenarioId, voice = false) => {
    if (!active || working.current || document.hidden) return;
    working.current = true;
    setBusy(true);
    setLastScenario(scenarioId);
    if (voice) {
      setListening(true);
      timers.current.push(setTimeout(() => {
        setListening(false);
        append({ role: "user", key: `questions.${scenarioId}`, scenarioId });
        finishReply(scenarioId);
      }, 2000));
    } else {
      append({ role: "user", key: `questions.${scenarioId}`, scenarioId });
      finishReply(scenarioId);
    }
  };

  const renderMessage = (message: Message) => {
    if (message.text !== undefined) return message.text;
    if (!message.key) return "";
    if (!message.scenarioId) return t(message.key);
    const scenario = conversationScenarios.find((item) => item.id === message.scenarioId)!;
    const batch = getBatch(scenario.batchId);
    return t(message.key, {
      batchId: batch.id,
      fruit: td(`fruits.${batch.fruit}`),
      quantity: td("quantity", { quantity: format.number(batch.stockKg) }),
      grade: td("grade", { grade: batch.grade }),
    });
  };

  const reset = () => {
    cancelPending();
    setMessages([{ id: 0, role: "assistant", key: "welcome" }]);
    setLastScenario(null);
    setDraft("");
  };

  return (
    <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]" aria-label={t("title")}>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-center gap-3 border-b border-border bg-primary/8 p-5">
          <div className="rounded-full bg-primary p-3 text-on-primary"><Sprout size={23} aria-hidden="true" /></div>
          <div><h2 className="font-display text-lg font-semibold text-foreground">{t("title")}</h2><p className="text-sm text-foreground-muted">{t("subtitle")}</p></div>
        </div>
        <div ref={transcript} role="log" aria-label={t("conversation")} aria-live="polite" aria-relevant="additions text" className="flex h-[25rem] flex-col gap-4 overflow-y-auto bg-background-alt/70 p-4 sm:p-6">
          {messages.map((message) => (
            <div key={message.id} data-message-role={message.role} className={`max-w-[90%] whitespace-pre-wrap break-words rounded-2xl p-4 text-sm leading-relaxed sm:max-w-[80%] ${message.role === "user" ? "self-end rounded-ee-sm bg-primary text-on-primary" : "self-start rounded-es-sm border border-border bg-surface text-foreground"}`}>
              <span className="sr-only">{message.role === "user" ? t("you") : t("assistant")}: </span>{renderMessage(message)}
            </div>
          ))}
          {busy && <p role="status" className="self-start rounded-xl border border-border bg-surface px-4 py-3 text-sm text-foreground-muted"><span className="motion-safe:animate-pulse">{listening ? t("listening") : t("typing")}</span></p>}
        </div>
        <form className="flex gap-2 border-t border-border p-4" onSubmit={(event) => {
          event.preventDefault();
          if (!draft.trim() || working.current || !active) return;
          working.current = true;
          setBusy(true);
          append({ role: "user", text: draft.trim() });
          setDraft("");
          finishReply();
        }}>
          <label htmlFor="farmer-message" className="sr-only">{t("messageLabel")}</label>
          <input id="farmer-message" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={t("placeholder")} disabled={busy} maxLength={500} className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-foreground-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60" />
          <Button type="submit" disabled={busy || !draft.trim()} aria-label={t("send")} iconLeft={<Send size={17} aria-hidden="true" />}><span className="hidden sm:inline">{t("send")}</span></Button>
        </form>
      </div>
      <aside className="space-y-5">
        <div className="rounded-2xl border border-border bg-surface p-5">
          <h3 className="flex items-center gap-2 font-semibold text-foreground"><MessageCircle size={18} aria-hidden="true" />{t("examples")}</h3>
          <div className="mt-4 flex flex-col gap-2">{conversationScenarios.map((scenario) => <Button key={scenario.id} variant="outline" className="h-auto min-h-10 justify-start whitespace-normal py-3 text-start" disabled={busy} onClick={() => runScenario(scenario.id)}>{t(`questions.${scenario.id}`)}</Button>)}</div>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-5">
          <h3 className="font-semibold text-foreground">{t("voiceTitle")}</h3>
          <p className="mt-2 text-sm leading-relaxed text-foreground-muted">{t("voiceNotice")}</p>
          <Button variant="secondary" fullWidth className="mt-4" disabled={busy} onClick={() => runScenario("storage", true)} iconLeft={<Mic size={17} aria-hidden="true" />}>{t("simulateVoice")}</Button>
          <div className="mt-4 flex flex-col gap-2"><Button variant="ghost" fullWidth disabled={busy || !lastScenario} onClick={() => { if (lastScenario) runScenario(lastScenario); }}>{t("replay")}</Button><Button variant="outline" fullWidth onClick={reset} iconLeft={<RotateCcw size={16} aria-hidden="true" />}>{t("reset")}</Button></div>
        </div>
      </aside>
    </section>
  );
}
