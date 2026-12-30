"use client";

import type { PersistStorage, StorageValue } from "zustand/middleware";

/*
 * Saving to localStorage means serialising every chat. Doing that on each streamed word makes
 * long histories stutter, so writes are batched, and flushed when the page is hidden or closed.
 */
const DELAY_MS = 400;
const pending = new Map<string, unknown>();
let timer: ReturnType<typeof setTimeout> | null = null;
let warned = false;

export const STORAGE_FULL_EVENT = "hydra:storage-full";

export function flushStorage() {
  if (timer) clearTimeout(timer);
  timer = null;
  for (const [name, value] of pending) {
    try {
      localStorage.setItem(name, JSON.stringify(value));
      pending.delete(name);
    } catch (e) {
      // Browser storage is full (about 5 MB). Keep running from memory and tell the user once.
      pending.delete(name);
      console.warn("Hydra could not save on this device:", e);
      if (!warned) {
        warned = true;
        window.dispatchEvent(new Event(STORAGE_FULL_EVENT));
      }
    }
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flushStorage);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flushStorage());
}

export function batchedStorage<S>(): PersistStorage<S> {
  return {
    getItem: (name) => {
      try {
        const raw = localStorage.getItem(name);
        return raw ? (JSON.parse(raw) as StorageValue<S>) : null;
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      pending.set(name, value); // state is immutable, so holding the reference is safe
      timer ??= setTimeout(flushStorage, DELAY_MS);
    },
    removeItem: (name) => {
      pending.delete(name);
      localStorage.removeItem(name);
    },
  };
}
