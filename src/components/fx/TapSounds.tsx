"use client";

import { useEffect } from "react";
import { sfx } from "@/lib/sfx";

/** Plays a soft tap sound for every button, link and toggle (can be turned off in settings). */
export default function TapSounds() {
  useEffect(() => {
    const on = (e: PointerEvent) => {
      if (e.button !== 0) return;
      // touch: sound is only allowed on release; mouse: play right away on press
      if ((e.type === "pointerdown") !== (e.pointerType === "mouse")) return;
      const el = (e.target as HTMLElement | null)?.closest("button, a, [role=button], [role=radio], [role=tab], input[type=range], select, label");
      if (!el || (el as HTMLButtonElement).disabled) return;
      const toggle = el.getAttribute("aria-pressed") != null || el.getAttribute("role") === "radio" || el.getAttribute("role") === "tab";
      sfx(toggle ? "toggle" : "tap");
    };
    window.addEventListener("pointerdown", on, { capture: true, passive: true });
    window.addEventListener("pointerup", on, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", on, { capture: true });
      window.removeEventListener("pointerup", on, { capture: true });
    };
  }, []);
  return null;
}
