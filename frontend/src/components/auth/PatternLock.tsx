"use client";

import { useRef, useState, type PointerEvent } from "react";

const points = [
  [16.67, 16.67], [50, 16.67], [83.33, 16.67],
  [16.67, 50], [50, 50], [83.33, 50],
  [16.67, 83.33], [50, 83.33], [83.33, 83.33],
] as const;

export default function PatternLock({ value, onChange, disabled, label, hint, selectedLabel, clearLabel }: {
  value: number[]; onChange: (pattern: number[]) => void; disabled?: boolean;
  label: string; hint: string; selectedLabel: string; clearLabel: string;
}) {
  const board = useRef<HTMLDivElement>(null);
  const [drawing, setDrawing] = useState(false);

  function add(dot: number) {
    if (!disabled && !value.includes(dot)) onChange([...value, dot]);
  }
  function dotAt(event: PointerEvent<HTMLDivElement>) {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-pattern-dot]");
    if (target && board.current?.contains(target)) add(Number(target.dataset.patternDot));
  }
  function start(event: PointerEvent<HTMLDivElement>) {
    if (disabled) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrawing(true);
    dotAt(event);
  }
  function finish(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setDrawing(false);
  }

  return <fieldset className="space-y-3" disabled={disabled}>
    <div className="flex items-end justify-between gap-4">
      <div><legend className="text-sm font-semibold text-primary">{label}</legend><p className="mt-1 text-xs leading-relaxed text-foreground-muted">{hint}</p></div>
      <button type="button" onClick={() => onChange([])} disabled={!value.length || disabled} className="focus-ring-custom min-h-11 rounded-lg px-3 text-sm font-medium text-primary underline underline-offset-4 disabled:opacity-40">{clearLabel}</button>
    </div>
    <div ref={board} onPointerDown={start} onPointerMove={(event) => drawing && dotAt(event)} onPointerUp={finish} onPointerCancel={finish}
      className="relative mx-auto aspect-square w-full max-w-72 touch-none select-none rounded-3xl border border-primary/15 bg-background-light p-5 shadow-[inset_0_0_0_1px_rgba(255,255,255,.7)]"
      aria-label={label}>
      <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 100 100" aria-hidden="true">
        {value.slice(1).map((dot, index) => <line key={`${value[index]}-${dot}`} x1={points[value[index] - 1][0]} y1={points[value[index] - 1][1]} x2={points[dot - 1][0]} y2={points[dot - 1][1]} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="text-primary" />)}
      </svg>
      <div className="relative grid size-full grid-cols-3 grid-rows-3 place-items-center">
        {points.map((_, index) => {
          const dot = index + 1; const order = value.indexOf(dot); const selected = order >= 0;
          return <button key={dot} type="button" data-pattern-dot={dot} onClick={() => add(dot)} aria-label={`${selectedLabel} ${dot}${selected ? `, ${order + 1}` : ""}`} aria-pressed={selected}
            className={`focus-ring-custom relative grid size-14 place-items-center rounded-full border-2 transition-colors sm:size-16 ${selected ? "border-primary bg-primary text-on-primary" : "border-primary/45 bg-surface text-primary hover:border-primary"}`}>
            <span className={`size-3 rounded-full ${selected ? "bg-on-primary" : "bg-primary"}`} aria-hidden="true" />
            {selected && <span className="absolute -right-1 -top-1 grid size-6 place-items-center rounded-full border-2 border-surface bg-secondary text-xs font-bold text-primary">{order + 1}</span>}
          </button>;
        })}
      </div>
    </div>
    <p className="sr-only" aria-live="polite">{value.length ? value.join(", ") : hint}</p>
  </fieldset>;
}
