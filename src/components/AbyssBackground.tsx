"use client";

import { useEffect, useRef } from "react";
import { useLive } from "@/lib/live";
import { currentTheme } from "@/lib/useTheme";

interface P {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  hue: number;
  tw: number;
}

// Deep-ocean backdrop: light shafts from the surface + bioluminescent plankton
// that drift upward and glow brighter near the cursor and when Hydra is active.
export default function AbyssBackground() {
  const ref = useRef<HTMLCanvasElement>(null);
  const spot = useRef<HTMLDivElement>(null);

  // A soft glow that follows the cursor (mouse/trackpad only).
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const el = spot.current;
    if (!el) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.transform = `translate(${e.clientX - 300}px, ${e.clientY - 300}px)`;
        el.style.opacity = "1";
      });
    };
    window.addEventListener("pointermove", move);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
    };
  }, []);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0,
      h = 0,
      dpr = 1;
    let parts: P[] = [];
    const mouse = { x: -9999, y: -9999 };
    let raf = 0;
    let idle = 0;
    let t = 0;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(160, (w * h) / 9000));
      parts = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() * 1.8 + 0.3,
        vx: (Math.random() - 0.5) * 0.12,
        vy: -(Math.random() * 0.25 + 0.05),
        hue: Math.random() < 0.75 ? 0 : 1,
        tw: Math.random() * Math.PI * 2,
      }));
    };

    const onMove = (e: PointerEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };

    // Pre-draw each plankton glow once per theme; stamping it is far cheaper than a new gradient per dot.
    const sprites = new Map<number, HTMLCanvasElement>();
    const sprite = (hue: number) => {
      let s = sprites.get(hue);
      if (!s) {
        s = document.createElement("canvas");
        s.width = s.height = 64;
        const c = s.getContext("2d")!;
        const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, `hsla(${hue}, 95%, 70%, 1)`);
        g.addColorStop(1, `hsla(${hue}, 95%, 60%, 0)`);
        c.fillStyle = g;
        c.fillRect(0, 0, 64, 64);
        sprites.set(hue, s);
      }
      return s;
    };

    const draw = () => {
      // Nothing to paint by day or behind text: skip the work, not just the pixels.
      const { mode: depth, calm } = document.documentElement.dataset;
      if (depth === "day" || calm === "1") {
        if (!reduce) idle = window.setTimeout(() => (raf = requestAnimationFrame(draw)), 250);
        return;
      }
      t += 1;
      const { mode, level } = useLive.getState();
      const th = currentTheme();
      const energy = mode === "idle" ? 0 : 0.35 + level * 0.65;
      ctx.clearRect(0, 0, w, h);

      // Light shafts from the surface
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 5; i++) {
        const base = (w / 5) * i + Math.sin(t / 400 + i * 1.7) * 60;
        const g = ctx.createLinearGradient(0, 0, 0, h * 0.85);
        const a = 0.035 + 0.02 * Math.sin(t / 220 + i);
        g.addColorStop(0, `rgba(${th.shaft}, ${a})`);
        g.addColorStop(1, `rgba(${th.shaft}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(base - 40, 0);
        ctx.lineTo(base + 60, 0);
        ctx.lineTo(base + 220 + Math.sin(t / 300 + i) * 40, h * 0.85);
        ctx.lineTo(base - 140, h * 0.85);
        ctx.closePath();
        ctx.fill();
      }

      // Plankton
      for (const p of parts) {
        if (!reduce) {
          p.x += p.vx + Math.sin((p.y + t) / 90) * 0.08;
          p.y += p.vy * (1 + energy * 2.5);
        }
        if (p.y < -10) {
          p.y = h + 10;
          p.x = Math.random() * w;
        }
        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;
        const dx = p.x - mouse.x,
          dy = p.y - mouse.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        const near = Math.max(0, 1 - d / 180);
        if (near > 0 && !reduce) {
          p.x += (dx / (d || 1)) * near * 0.9;
          p.y += (dy / (d || 1)) * near * 0.9;
        }
        const tw = 0.5 + 0.5 * Math.sin(t / 30 + p.tw);
        const alpha = Math.min(1, 0.15 + tw * 0.45 + near * 0.8 + energy * 0.3);
        const r = p.r * (1 + near * 1.6 + energy * 0.6);
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite(th.hues[p.hue]), p.x - r * 6, p.y - r * 6, r * 12, r * 12);
      }
      ctx.restore();
      if (!reduce) raf = requestAnimationFrame(draw);
    };

    resize();
    draw();
    const onResize = () => {
      resize();
      if (reduce) draw();
    };
    // With motion reduced there is no loop, so repaint when the theme changes.
    const themeWatch = reduce ? new MutationObserver(draw) : null;
    themeWatch?.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-mode", "data-calm"] });
    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onMove);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(idle);
      themeWatch?.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(120% 80% at 50% -10%, var(--bg-1) 0%, var(--bg-2) 30%, var(--bg-3) 60%, var(--bg-4) 100%)",
        }}
      />
      <div
        className="absolute -left-1/4 top-1/3 h-[60vmax] w-[60vmax] rounded-full opacity-30 blur-3xl"
        style={{ background: "radial-gradient(circle, rgb(var(--glow-2-rgb)/0.35), transparent 60%)" }}
      />
      <div
        className="absolute -right-1/4 bottom-0 h-[55vmax] w-[55vmax] rounded-full opacity-30 blur-3xl"
        style={{ background: "radial-gradient(circle, rgb(var(--glow-rgb)/0.28), transparent 60%)" }}
      />
      <div className="caustics day-only absolute inset-0" />
      <div className="deep-only deep-fx absolute inset-0">
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
      <div className="scanlines absolute inset-0" />
      <div className="scan-sweep absolute inset-x-0 top-0 h-[22vh]" />
      <div
        ref={spot}
        className="absolute left-0 top-0 h-[600px] w-[600px] rounded-full opacity-0 transition-opacity duration-700"
        style={{ background: "radial-gradient(circle, rgb(var(--glow-rgb)/0.09), rgb(var(--glow-2-rgb)/0.04) 40%, transparent 70%)" }}
      />
      <div
        className="absolute inset-0"
        style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.55) 100%)" }}
      />
      {/* holographic grid floor */}
      <div
        className="absolute inset-x-0 bottom-0 h-[46vh] overflow-hidden opacity-90"
        style={{
          perspective: "520px",
          maskImage: "linear-gradient(to top, #000 0%, rgba(0,0,0,0.6) 45%, transparent 100%)",
          WebkitMaskImage: "linear-gradient(to top, #000 0%, rgba(0,0,0,0.6) 45%, transparent 100%)",
        }}
      >
        <div className="holo-grid absolute -left-1/2 -right-1/2 bottom-0 h-[260%]" style={{ transform: "rotateX(62deg)", transformOrigin: "50% 100%" }} />
        <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-glow/60 to-transparent" />
      </div>
      </div>

    </div>
  );
}
