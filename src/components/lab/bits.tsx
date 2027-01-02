"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import clsx from "clsx";
import { useView } from "@/lib/view";
import { getHead } from "@/lib/models";
import type { RunStatus } from "@/lib/lab";

export const memoryClick = () => useView.getState().setView("memory");

export function Page({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return <div className={clsx("mx-auto w-full px-4 pb-16 pt-6 sm:px-6 sm:pt-10", wide ? "max-w-5xl" : "max-w-3xl")}>{children}</div>;
}

export function PageTitle({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="font-display text-2xl font-semibold text-ink sm:text-[2rem] sm:leading-tight">{title}</h1>
      <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-dim">{children}</p>
    </header>
  );
}

type Kind = "main" | "soft" | "quiet" | "danger";
export function Btn({ kind = "soft", busy, className, children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: Kind; busy?: boolean }) {
  return (
    <button
      type="button"
      {...p}
      disabled={p.disabled || busy}
      className={clsx(
        "tap inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-medium transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45",
        kind === "main" && "bg-glow font-semibold text-abyss-0 hover:bg-glow-soft",
        kind === "soft" && "border border-line text-ink hover:border-ink-faint",
        kind === "quiet" && "text-ink-dim hover:bg-white/5 hover:text-ink",
        kind === "danger" && "text-ink-dim hover:bg-danger/10 hover:text-danger",
        className,
      )}
    >
      {busy && <Loader2 size={15} className="animate-spin" />}
      {children}
    </button>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-2xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-sm text-danger-soft">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
      <span className="min-w-0 break-words">{children}</span>
    </div>
  );
}

const STATUS: Record<RunStatus, string> = { planning: "Planning", review: "Needs your approval", running: "Working", waiting: "Needs your OK", paused: "Paused", done: "Finished", error: "Stopped" };
export function StatusTag({ status }: { status: RunStatus }) {
  const live = status === "running" || status === "planning";
  const you = status === "review" || status === "waiting";
  return (
    <span className={clsx("inline-flex shrink-0 items-center gap-1.5 text-xs", you ? "font-semibold text-gold" : live ? "text-glow" : status === "error" ? "text-danger" : "text-ink-faint")}>
      <span className={clsx("h-1.5 w-1.5 rounded-full bg-current", live && "animate-pulse")} />
      {STATUS[status]}
    </span>
  );
}

export const headName = (id?: string) => (id ? getHead(id).name : "");

export const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60_000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

/** A text box that grows with what's typed. */
export function Grow({ value, onChange, className, ...p }: Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value"> & { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return <textarea ref={ref} rows={1} {...p} value={value} onChange={(e) => onChange(e.target.value)} className={clsx("field resize-none leading-relaxed", className)} />;
}

/** Ask for the goal or question, with a few examples to start from. */
export function Starter({ label, placeholder, button, examples, onStart }: { label: string; placeholder: string; button: string; examples: string[]; onStart: (t: string) => void }) {
  const [text, setText] = useState("");
  const go = () => text.trim() && onStart(text.trim());
  return (
    <div>
      <form
        className="panel p-3"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <Grow
          value={text}
          onChange={setText}
          aria-label={label}
          placeholder={placeholder}
          maxLength={2000}
          className="min-h-[76px] !border-transparent !bg-transparent"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              go();
            }
          }}
        />
        <div className="flex justify-end">
          <Btn kind="main" type="submit" disabled={!text.trim()}>
            {button}
          </Btn>
        </div>
      </form>
      <div className="mt-3 flex flex-col items-start gap-1">
        {examples.map((x) => (
          <button key={x} onClick={() => setText(x)} className="tap flex items-center rounded-lg px-2 py-1.5 text-left text-sm text-ink-dim hover:bg-white/5 hover:text-ink">
            {x}
          </button>
        ))}
      </div>
    </div>
  );
}
