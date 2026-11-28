"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, Battery, Brain, Cpu, Gauge, Info, Timer, X, Zap } from "lucide-react";
import { useHydra, useActiveChat, today } from "@/lib/store";
import { getHead } from "@/lib/models";
import HudCorners from "./fx/HudCorners";
import { useCountUp } from "./fx/fx";

const USD_TO_INR = 84;

const fmt = (n: number) =>
  n >= 1_000_000 ? (n / 1_000_000).toFixed(2) + "M" : n >= 10_000 ? (n / 1000).toFixed(1) + "k" : n.toLocaleString();

function Ring({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max ? Math.min(1, value / max) : 0;
  const shownPct = useCountUp(pct * 100);
  const R = 52;
  const C = 2 * Math.PI * R;
  return (
    <div className="relative mx-auto h-36 w-36">
      <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: "var(--glow)" }} />
            <stop offset="1" style={{ stopColor: "var(--glow-2)" }} />
          </linearGradient>
        </defs>
        <circle cx="64" cy="64" r={R} fill="none" stroke="rgba(120,200,255,0.08)" strokeWidth="10" />
        {Array.from({ length: 40 }).map((_, i) => (
          <line
            key={i}
            x1="64"
            y1="4"
            x2="64"
            y2="8"
            stroke="rgba(120,200,255,0.18)"
            strokeWidth="1"
            transform={`rotate(${i * 9} 64 64)`}
          />
        ))}
        <motion.circle
          cx="64"
          cy="64"
          r={R}
          fill="none"
          stroke="url(#ringGrad)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={C}
          initial={false}
          animate={{ strokeDashoffset: C * (1 - Math.max(pct, 0.004)) }}
          transition={{ type: "spring", stiffness: 60, damping: 18 }}
          style={{ filter: "drop-shadow(0 0 6px rgb(var(--glow-rgb)/0.6))" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <div className="font-display text-2xl font-semibold text-ink">{shownPct.toFixed(pct < 0.1 ? 2 : 1)}%</div>
        <div className="text-[10px] uppercase tracking-[0.2em] text-ink-faint">{label}</div>
      </div>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  sub,
  tip,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  sub?: string;
  tip?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-line bg-white/[0.025] p-3">
      <div className="flex items-center gap-1.5 whitespace-nowrap text-[10px] uppercase tracking-[0.12em] text-ink-faint">
        {icon}
        {label}
        {tip && <InfoTip title={label}>{tip}</InfoTip>}
      </div>
      <div className="mt-1 font-display text-lg font-semibold text-ink">{value}</div>
      {sub && <div className="text-[11px] text-ink-faint">{sub}</div>}
    </div>
  );
}

/** A small ⓘ that explains a stat: hover on laptops, tap on phones. */
function InfoTip({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    // Not `relative`: the popover anchors to the whole stat row, so it never runs off the panel edge.
    <span
      ref={ref}
      className="inline-flex"
      onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`What is ${title}?`}
        aria-expanded={open}
        className={`flex h-4 w-4 items-center justify-center rounded-full transition ${open ? "text-glow" : "text-ink-faint hover:text-glow"}`}
      >
        <Info size={12} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.span
            role="tooltip"
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            className="pointer-events-none absolute inset-x-0 top-full z-50 mt-1.5 block rounded-2xl border border-glow/25 bg-[#061226] p-3 text-left text-[11.5px] normal-case leading-relaxed tracking-normal text-ink-dim shadow-[0_20px_50px_-10px_rgba(0,0,0,0.8),0_0_30px_-12px_rgb(var(--glow-rgb)/0.5)]"
          >
            <span className="mb-1 block text-[12px] font-semibold text-ink">{title}</span>
            {children}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

function CountUp({ value }: { value: number }) {
  return <>{fmt(Math.round(useCountUp(value)))}</>;
}

function Bar({
  label,
  value,
  max,
  color,
  tip,
}: {
  label: string;
  value: number;
  max: number;
  color: string;
  tip?: React.ReactNode;
}) {
  const pct = max ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div>
      <div className="relative mb-1 flex justify-between text-[11px]">
        <span className="flex items-center gap-1 text-ink-dim">
          {label}
          {tip && <InfoTip title={label}>{tip}</InfoTip>}
        </span>
        <span className="font-mono text-ink">
          <CountUp value={value} />
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
        <motion.div
          className="h-full rounded-full"
          style={{ background: color, boxShadow: `0 0 10px ${color}` }}
          initial={false}
          animate={{ width: `${pct}%` }}
          transition={{ type: "spring", stiffness: 80, damping: 20 }}
        />
      </div>
    </div>
  );
}

function Quota({ label, remaining, limit, reset }: { label: string; remaining: number | null; limit: number | null; reset: string | null }) {
  const pct = remaining != null && limit ? remaining / limit : null;
  const color = pct == null ? "#4b6683" : pct > 0.5 ? "var(--glow)" : pct > 0.2 ? "#facc15" : "#fb7185";
  return (
    <div className="flex items-center gap-3">
      <div className="relative h-5 w-10 rounded-md border border-line p-[2px]">
        <div className="absolute -right-[4px] top-1/2 h-2 w-[3px] -translate-y-1/2 rounded-r bg-line" />
        <motion.div
          className="h-full rounded-[3px]"
          style={{ background: color, boxShadow: `0 0 8px ${color}` }}
          initial={false}
          animate={{ width: pct == null ? "0%" : `${Math.max(4, pct * 100)}%` }}
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[11px] text-ink-dim">{label}</div>
        <div className="font-mono text-[11px] text-ink">
          {remaining == null ? "—" : `${fmt(remaining)} / ${fmt(limit ?? 0)} left`}
          {reset && <span className="text-ink-faint"> · resets {reset}</span>}
        </div>
      </div>
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <div className="flex h-12 items-end gap-1.5">
      {values.map((v, i) => (
        <motion.div
          key={i}
          className="flex-1 rounded-t-md"
          style={{
            background: i === values.length - 1 ? "linear-gradient(var(--glow),#0e7490)" : "linear-gradient(#a78bfa66,#a78bfa22)",
          }}
          initial={false}
          animate={{ height: `${Math.max(6, (v / max) * 100)}%` }}
        />
      ))}
    </div>
  );
}

export default function TokenHUD({ onClose }: { onClose?: () => void }) {
  const chat = useActiveChat();
  const limits = useHydra((s) => s.limits);
  const daily = useHydra((s) => s.daily);
  const settings = useHydra((s) => s.settings);

  const assistant = (chat?.messages ?? []).filter((m) => m.role === "assistant" && m.usage);
  const last = assistant[assistant.length - 1];
  const u = last?.usage;
  const head = getHead(last?.headId ?? settings.headId);

  // Every model call in this chat: normal replies, council heads and judges.
  const calls = (chat?.messages ?? []).flatMap((m) => [
    ...(m.usage ? [{ headId: m.headId ?? settings.headId, u: m.usage }] : []),
    ...Object.entries(m.council?.heads ?? {}).flatMap(([id, h]) => (h.usage ? [{ headId: id, u: h.usage }] : [])),
  ]);
  const session = calls.reduce(
    (a, { u }) => ({ prompt: a.prompt + u.prompt, completion: a.completion + u.completion, reasoning: a.reasoning + u.reasoning }),
    { prompt: 0, completion: 0, reasoning: 0 },
  );
  const cost = calls.reduce((a, { headId, u }) => {
    const h = getHead(headId);
    return a + (u.prompt * h.price.input + u.completion * h.price.output) / 1e6;
  }, 0);

  const tps = u?.completionTime ? Math.round(u.completion / u.completionTime) : null;
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const k = d.toISOString().slice(0, 10);
    const s = daily[k];
    return s ? s.prompt + s.completion : 0;
  });
  const t = daily[today()];
  const lastMax = u ? Math.max(u.prompt, u.completion) : 1;

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="font-display text-sm font-semibold tracking-wide text-ink">Token Reactor</div>
          <div className="text-[11px] text-ink-faint">Live usage · {head.name}</div>
        </div>
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-glow opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-glow" />
          </span>
          {onClose && (
            <button onClick={onClose} className="rounded-lg p-1.5 text-ink-dim hover:bg-white/5" aria-label="Close token dashboard">
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="relative rounded-3xl border border-line bg-white/[0.02] p-4">
        <HudCorners size={12} inset={-2} color="rgb(var(--glow-2-rgb)/0.7)" />
        <Ring value={u?.prompt ?? 0} max={head.context} label="memory used" />
        <div className="mt-1 flex items-center justify-center gap-1 text-center text-[11px] text-ink-faint">
          {fmt(u?.prompt ?? 0)} of {fmt(head.context)} context tokens
          <InfoTip title="Memory used">
            How full Hydra&apos;s <b className="text-ink">short-term memory</b> (its context window) is in this chat. {head.name} can hold about{" "}
            {fmt(head.context)} tokens, roughly 100,000 words. If a chat ever fills it, the oldest messages are forgotten, so start a new
            chat for a new topic.
          </InfoTip>
        </div>
      </div>

      <div className="relative grid grid-cols-2 gap-2">
        <Stat
          icon={<Zap size={11} />}
          label="Speed"
          value={tps ? `${fmt(tps)} t/s` : "—"}
          sub="tokens per second"
          tip={
            <>
              How fast Hydra <b className="text-ink">wrote</b> its last answer, in tokens per second (about ¾ of a word each). Hydra runs on Groq&apos;s
              special AI chips, which is why answers appear almost instantly.
            </>
          }
        />
        <Stat
          icon={<Timer size={11} />}
          label="First token"
          value={u?.firstTokenMs != null ? `${u.firstTokenMs} ms` : "—"}
          sub={u ? `total ${(u.totalMs / 1000).toFixed(2)}s` : "waiting"}
          tip={
            <>
              How long you waited before the <b className="text-ink">first word</b> appeared (1000 ms = 1 second). &quot;Total&quot; is the time for the whole
              answer, including any web searches.
            </>
          }
        />
      </div>

      <div className="space-y-3 rounded-2xl border border-line bg-white/[0.02] p-3">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-ink-faint">
          <Activity size={11} /> Last reply
        </div>
        <Bar
          label="Input (you + history)"
          value={u?.prompt ?? 0}
          max={lastMax}
          color="var(--glow-3)"
          tip={
            <>
              Everything Hydra had to <b className="text-ink">read</b> before answering: your message, the earlier messages in this chat,
              its built-in instructions, and any web pages it searched. It grows as a chat gets longer, so start a{" "}
              <b className="text-ink">New conversation</b> to keep replies fast and save your free limit.
            </>
          }
        />
        <Bar
          label="Output (answer)"
          value={(u?.completion ?? 0) - (u?.reasoning ?? 0)}
          max={lastMax}
          color="var(--glow)"
          tip={
            <>
              What Hydra <b className="text-ink">wrote</b> back to you. A token is about ¾ of an English word, so 100 tokens is roughly 75
              words.
            </>
          }
        />
        <Bar
          label="Thinking"
          value={u?.reasoning ?? 0}
          max={lastMax}
          color="var(--glow-2)"
          tip={
            <>
              Tokens Hydra spent <b className="text-ink">reasoning privately</b> before it answered. Harder questions (maths, code, tricky
              logic) mean more thinking. Open <b className="text-ink">Hydra&apos;s thoughts</b> on an answer to read it.
            </>
          }
        />
      </div>

      <div className="relative grid grid-cols-2 gap-2">
        <Stat
          icon={<Cpu size={11} />}
          label="This chat"
          value={<CountUp value={session.prompt + session.completion} />}
          sub={`${fmt(session.reasoning)} thinking`}
          tip={
            <>
              <b className="text-ink">All tokens</b> used in this conversation so far: every question Hydra read, every answer and all its thinking,
              including every head in Council Mode.
            </>
          }
        />
        <Stat
          icon={<Brain size={11} />}
          label="You saved"
          value={`₹${(cost * USD_TO_INR).toFixed(cost * USD_TO_INR < 1 ? 3 : 2)}`}
          sub="paid AI would charge this · Hydra is free"
          tip={
            <>
              What this chat <b className="text-ink">would have cost</b> on a paid AI service at typical prices for these models. Hydra uses free plans,
              so you pay <b className="text-ink">₹0</b>.
            </>
          }
        />
      </div>

      <div className="relative rounded-2xl border border-line bg-white/[0.02] p-3">
        <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-[0.16em] text-ink-faint">
          <span className="flex items-center gap-1.5">
            <Gauge size={11} /> Last 7 days
            <InfoTip title="Last 7 days">
              How many tokens you used <b className="text-ink">each day</b> this week, across all chats and study packs. The bright bar is today.
            </InfoTip>
          </span>
          <span className="normal-case tracking-normal text-ink-dim">
            today {fmt((t?.prompt ?? 0) + (t?.completion ?? 0))} · {t?.messages ?? 0} replies
          </span>
        </div>
        <Sparkline values={days} />
      </div>

      <div className="relative space-y-3 rounded-2xl border border-line bg-white/[0.02] p-3">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-ink-faint">
          <Battery size={11} /> Free quota
          <InfoTip title="Free quota">
            Hydra&apos;s <b className="text-ink">free-plan limits</b> for the head that answered last: requests per day and tokens per minute. They refill
            by themselves (see &quot;resets&quot;). If a head runs low, Hydra switches to another head automatically.
          </InfoTip>
        </div>
        <Quota
          label="Requests (per day)"
          remaining={limits?.requestsRemaining ?? null}
          limit={limits?.requestsLimit ?? null}
          reset={limits?.requestsReset ?? null}
        />
        <Quota
          label="Tokens (per minute)"
          remaining={limits?.tokensRemaining ?? null}
          limit={limits?.tokensLimit ?? null}
          reset={limits?.tokensReset ?? null}
        />
      </div>
    </div>
  );
}
