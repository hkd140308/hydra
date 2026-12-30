// Server-only request protection shared by every /api route: same-origin check,
// rate limiting, body-size limits and error messages that never leak provider details.
import type { NextRequest } from "next/server";

export type RouteName = "chat" | "council" | "study" | "memory" | "speak" | "transcribe" | "lab";

/**
 * Requests allowed per visitor (IP) per minute. Generous for real use (a long study pack
 * needs ~20 calls), tight enough that one script can't drain the daily AI quota at full speed.
 */
export const LIMITS: Record<RouteName, number> = {
  chat: 20,
  council: 6,
  study: 45,
  memory: 20,
  speak: 30,
  transcribe: 40,
  lab: 40,
};
const WINDOW_MS = 60_000;
const MAX_KEYS = 5000;

/**
 * In-memory sliding window. Each warm server instance counts separately, so this is a speed
 * bump, not a global quota. A shared store (or Vercel's firewall) is needed for a hard limit.
 */
const hits = new Map<string, number[]>();

export function resetLimits() {
  hits.clear();
}

export function takeToken(key: string, limit: number, now = Date.now()): { ok: boolean; retryAfterS: number } {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return { ok: false, retryAfterS: Math.max(1, Math.ceil((recent[0] + WINDOW_MS - now) / 1000)) };
  }
  recent.push(now);
  hits.delete(key); // re-insert so the Map stays ordered by last use
  hits.set(key, recent);
  if (hits.size > MAX_KEYS) hits.delete(hits.keys().next().value!);
  return { ok: true, retryAfterS: 0 };
}

const fail = (error: string, status: number, headers?: Record<string, string>) =>
  Response.json({ error }, { status, headers: { "Cache-Control": "no-store", ...headers } });

/** Browsers always label POSTs with where they came from; other sites may not use Hydra's API. */
export function isSameOrigin(req: NextRequest): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

/** Returns a Response to send back if the request must be refused, or null if it may continue. */
export function guard(req: NextRequest, route: RouteName, maxBytes: number): Response | null {
  if (!isSameOrigin(req)) return fail("This request didn't come from Hydra.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > maxBytes) return fail("That's too large for Hydra to read at once.", 413);
  // Vercel sets x-real-ip itself, so visitors can't spoof it.
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const { ok, retryAfterS } = takeToken(`${route}:${ip}`, LIMITS[route]);
  if (!ok) return fail(`You're going very fast. Please try again in ${retryAfterS} seconds.`, 429, { "Retry-After": String(retryAfterS) });
  return null;
}

/** Parse a JSON object body, enforcing the size limit even when Content-Length is missing. */
export async function readJson<T>(req: NextRequest, maxBytes: number): Promise<T | Response> {
  let text: string;
  try {
    text = await req.text();
  } catch {
    return fail("Could not read the request.", 400);
  }
  if (text.length > maxBytes) return fail("That's too large for Hydra to read at once.", 413);
  try {
    const v = JSON.parse(text);
    if (v && typeof v === "object" && !Array.isArray(v)) return v as T;
  } catch {}
  return fail("Bad JSON", 400);
}

/**
 * What the visitor sees when a provider fails. Raw provider errors can include account ids,
 * model names and billing links, so those only go to the server log.
 */
export function publicError(status: number): string {
  if (status === 429) return "Hydra's heads are resting (free-tier limit). Try again in a minute.";
  if (status === 413) return "This conversation is too long for Hydra to read at once. Start a new chat or shorten the message.";
  if (status === 401 || status === 403) return "This head isn't available right now. Try another one.";
  if (status === 400) return "Hydra couldn't process that message. Try rephrasing it.";
  return "Hydra's connection to its heads failed. Please try again.";
}

export function logProvider(where: string, status: number, detail: string) {
  console.error(`[hydra] ${where} provider error ${status}: ${detail.slice(0, 300)}`);
}

/** Cancel upstream work when the visitor leaves or after `ms`. */
export const withTimeout = (signal: AbortSignal, ms: number) => AbortSignal.any([signal, AbortSignal.timeout(ms)]);
