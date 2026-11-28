"use client";

import { useEffect, useRef, useState } from "react";
import { animate } from "framer-motion";

const prefersReduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * 3D tilt toward the cursor with a moving light glare.
 * Spread the returned props onto any element that has `relative overflow-hidden`,
 * and render <Glare /> inside it.
 */
export function useTilt<T extends HTMLElement>(max = 9) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReduced() || !window.matchMedia("(pointer: fine)").matches) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.transform = `perspective(800px) rotateX(${(0.5 - y) * max}deg) rotateY(${(x - 0.5) * max}deg) translateZ(0)`;
        el.style.setProperty("--gx", `${x * 100}%`);
        el.style.setProperty("--gy", `${y * 100}%`);
        el.style.setProperty("--go", "1");
      });
    };
    const leave = () => {
      cancelAnimationFrame(raf);
      el.style.transform = "";
      el.style.setProperty("--go", "0");
    };
    el.style.transition = "transform 0.25s cubic-bezier(.2,.8,.2,1)";
    el.style.transformStyle = "preserve-3d";
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [max]);
  return ref;
}

/** The light reflection that follows the cursor on a tilt card. */
export function Glare({ color = "rgb(var(--glow-rgb)/0.22)" }: { color?: string }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
      style={{
        opacity: "var(--go, 0)" as unknown as number,
        background: `radial-gradient(420px circle at var(--gx, 50%) var(--gy, 50%), ${color}, transparent 45%)`,
      }}
    />
  );
}

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+=<>/\\|";

/** Text that "decodes" from random glyphs into the real words. */
export function DecodeText({ text, duration = 900, className }: { text: string; duration?: number; className?: string }) {
  const [out, setOut] = useState(text);
  useEffect(() => {
    if (prefersReduced()) {
      setOut(text);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const reveal = Math.floor(p * text.length);
      let s = "";
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        s += i < reveal || ch === " " ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      }
      setOut(s);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, duration]);
  return (
    <span className={className} aria-label={text}>
      <span aria-hidden>{out}</span>
    </span>
  );
}

/** Smoothly counts from the previous value to the new one. */
export function useCountUp(value: number, duration = 0.8) {
  const [shown, setShown] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    if (prefersReduced() || prev.current === value) {
      prev.current = value;
      setShown(value);
      return;
    }
    const controls = animate(prev.current, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setShown(v),
    });
    prev.current = value;
    return () => controls.stop();
  }, [value, duration]);
  return shown;
}
