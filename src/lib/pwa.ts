"use client";

import { create } from "zustand";
import { toast } from "./toast";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface PwaState {
  canInstall: boolean;
  installed: boolean;
  ios: boolean;
  install: () => Promise<void>;
}

let deferred: InstallEvent | null = null;

export const usePwa = create<PwaState>((set) => ({
  canInstall: false,
  installed: false,
  ios: false,
  install: async () => {
    if (deferred) {
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      deferred = null;
      set({ canInstall: false });
      if (outcome === "accepted") toast({ icon: "📲", title: "Hydra installed!", body: "Open it from your home screen or app list" });
      return;
    }
    if (usePwa.getState().ios)
      toast({ icon: "📲", title: "Install on iPhone", body: "Tap Share ⬆️ in Safari, then 'Add to Home Screen'" }, 7000);
    else toast({ icon: "📲", title: "Install Hydra", body: "Use your browser menu → 'Install app' or 'Add to Home screen'" }, 6000);
  },
}));

let started = false;
export function initPwa() {
  if (started || typeof window === "undefined") return;
  started = true;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
  usePwa.setState({ installed: standalone, ios, canInstall: ios && !standalone });
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    usePwa.setState({ canInstall: true });
  });
  window.addEventListener("appinstalled", () => usePwa.setState({ installed: true, canInstall: false }));
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
}
