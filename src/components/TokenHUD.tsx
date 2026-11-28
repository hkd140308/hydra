"use client";

import { motion } from "framer-motion";
import { Activity, Battery, Brain, Cpu, Gauge, Timer, X, Zap } from "lucide-react";
import { useHydra, useActiveChat, today } from "@/lib/store";
import { getHead } from "@/lib/models";

const USD_TO_INR = 84;

const fmt = (n: number) =>
  n >= 1_000_000 ? (n / 1_000_000).toFixed(2) + "M" : n >= 10_000 ? (n / 1000).toFixed(1) + "k" : n.toLocaleString();

function Ring({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max ? Math.min(1, value / max) : 0;
  const R = 52;
  const C = 2 * Math.PI * R;
  return (
    <div className="relative mx-auto h-36 w-36">
      <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#3ef2e0" />
            <stop offset="1" stopColor="#a78bfa" />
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
          style={{ filter: "drop-shadow(0 0 6px rgba(62,242,224,0.6))" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <div className="font-display text-2xl font-semibold text-ink">{(pct * 100).toFixed(pct < 0.1 ? 2 : 1)}%</div>
        <div className="text-[10px] uppercase tracking-[0.2em] text-ink-faint">{label}</div>
      </div>
    </div>
  );
}

function Stat({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-white/[0.025] p-3">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-ink-faint">
        {icon}
        {label}
      </div>
      <div className="mt-1 font-display text-lg font-semibold text-ink">{value}</div>
      {sub && <div className="text-[11px] text-ink-faint">{sub}</div>}
    </div>
  );
}

function Bar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = max ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-[11px]">
        <span className="text-ink-dim">{label}</span>
        <span className="font-mono text-ink">{fmt(value)}</span>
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
  const color = pct == null ? "#4b6683" : pct > 0.5 ? "#3ef2e0" : pct > 0.2 ? "#facc15" : "#fb7185";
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
            background: i === values.length - 1 ? "linear-gradient(#3ef2e0,#0e7490)" : "linear-gradient(#a78bfa66,#a78bfa22)",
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

      <div className="rounded-3xl border border-line bg-white/[0.02] p-4">
        <Ring value={u?.prompt ?? 0} max={head.context} label="memory used" />
        <div className="mt-1 text-center text-[11px] text-ink-faint">
          {fmt(u?.prompt ?? 0)} of {fmt(head.context)} context tokens
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Stat icon={<Zap size={11} />} label="Speed" value={tps ? `${fmt(tps)} t/s` : "—"} sub="tokens per second" />
        <Stat
          icon={<Timer size={11} />}
          label="First token"
          value={u?.firstTokenMs != null ? `${u.firstTokenMs} ms` : "—"}
          sub={u ? `total ${(u.totalMs / 1000).toFixed(2)}s` : "waiting"}
        />
      </div>

      <div className="space-y-3 rounded-2xl border border-line bg-white/[0.02] p-3">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-ink-faint">
          <Activity size={11} /> Last reply
        </div>
        <Bar label="Input (you + history)" value={u?.prompt ?? 0} max={lastMax} color="#60a5fa" />
        <Bar label="Output (answer)" value={(u?.completion ?? 0) - (u?.reasoning ?? 0)} max={lastMax} color="#3ef2e0" />
        <Bar label="Thinking" value={u?.reasoning ?? 0} max={lastMax} color="#a78bfa" />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Stat
          icon={<Cpu size={11} />}
          label="This chat"
          value={fmt(session.prompt + session.completion)}
          sub={`${fmt(session.reasoning)} thinking`}
        />
        <Stat
          icon={<Brain size={11} />}
          label="You saved"
          value={`₹${(cost * USD_TO_INR).toFixed(cost * USD_TO_INR < 1 ? 3 : 2)}`}
          sub="paid AI would charge this · Hydra is free"
        />
      </div>

      <div className="rounded-2xl border border-line bg-white/[0.02] p-3">
        <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-[0.16em] text-ink-faint">
          <span className="flex items-center gap-1.5">
            <Gauge size={11} /> Last 7 days
          </span>
          <span className="normal-case tracking-normal text-ink-dim">
            today {fmt((t?.prompt ?? 0) + (t?.completion ?? 0))} · {t?.messages ?? 0} replies
          </span>
        </div>
        <Sparkline values={days} />
      </div>

      <div className="space-y-3 rounded-2xl border border-line bg-white/[0.02] p-3">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-ink-faint">
          <Battery size={11} /> Free quota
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
