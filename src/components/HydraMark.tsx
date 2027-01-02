import { HEADS } from "@/lib/models";

/** Hydra's flat mark: three necks, one per head, rising from one body. */
export default function HydraMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="14 20 100 88" width={size} height={size * 0.88} className={className} aria-hidden>
      <g fill="none" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round">
        <path d="M52 100C52 76 30 74 30 50l-9 7" stroke="#5a9f3c" />
        <path d="M76 100c0-24 22-26 22-50l9 7" stroke="#e46a3a" />
        <path d="M64 102V32l-12 8" stroke="#2f86d6" />
      </g>
      <path d="M38 104a26 20 0 0 1 52 0z" fill="var(--ink)" />
    </svg>
  );
}

/** Hydra wears its mark; the other personas (and ones people make) keep their emoji. */
export function PersonaMark({ persona, size = 20 }: { persona: { id: string; emoji: string }; size?: number }) {
  return persona.id === "hydra" ? (
    <HydraMark size={size} className="shrink-0" />
  ) : (
    <span aria-hidden className="shrink-0 text-center leading-none" style={{ fontSize: size * 0.85, width: size }}>
      {persona.emoji}
    </span>
  );
}

/** Three dots, one per head. Filled: all three answer. Ringed: Hydra decides. Grey: one head answers. */
export function HeadDots({ state = "on" }: { state?: "on" | "auto" | "off" }) {
  return (
    <span aria-hidden className="flex shrink-0 gap-[3px]">
      {HEADS.map((h) => (
        <span
          key={h.id}
          className="h-[9px] w-[9px] rounded-full border-2"
          style={{ borderColor: state === "off" ? "var(--ink-faint)" : h.color, background: state === "on" ? h.color : "transparent", opacity: state === "off" ? 0.55 : 1 }}
        />
      ))}
    </span>
  );
}
