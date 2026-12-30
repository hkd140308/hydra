import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { LIMITS, resetLimits } from "@/lib/guard";
import { POST as chat } from "@/app/api/chat/route";
import { POST as council } from "@/app/api/council/route";
import { POST as study } from "@/app/api/study/route";
import { POST as memory } from "@/app/api/memory/route";
import { POST as speak } from "@/app/api/speak/route";
import { POST as transcribe } from "@/app/api/transcribe/route";

const HOST = "hydra.test";
const SECRET_ERROR = "Rate limit reached for model `x` in organization `org_SECRET123` on tokens per minute";

function req(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(`https://${HOST}${path}`, {
    method: "POST",
    headers: { host: HOST, origin: `https://${HOST}`, "x-real-ip": "1.1.1.1", ...headers },
    body: body instanceof FormData ? body : typeof body === "string" ? body : JSON.stringify(body),
  });
}
const ask = (extra: object = {}) => ({ messages: [{ role: "user", content: "hi" }], headId: "leviathan", personaId: "hydra", lang: "en", ...extra });
const events = async (r: Response) => (await r.text()).trim().split("\n").map((l) => JSON.parse(l));

const sse = (text: string) =>
  new Response(
    [
      { choices: [{ delta: { reasoning: "hmm" } }] },
      { choices: [{ delta: { content: text } }] },
      { choices: [], usage: { prompt_tokens: 5, completion_tokens: 2 } },
    ]
      .map((c) => `data: ${JSON.stringify(c)}\n\n`)
      .join("") + "data: [DONE]\n\n",
    { headers: { "x-ratelimit-limit-requests": "100" } },
  );
const limited = () => Response.json({ error: { message: SECRET_ERROR } }, { status: 429, headers: { "retry-after": "60" } });

type Upstream = (url: string, body: Record<string, unknown>) => Response;
let calls: { url: string; body: Record<string, unknown> }[];
const upstream = (fn: Upstream) =>
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const body = typeof init.body === "string" ? JSON.parse(init.body) : {};
    calls.push({ url, body });
    return fn(url, body);
  });

beforeEach(() => {
  calls = [];
  resetLimits();
  vi.stubEnv("GROQ_API_KEY", "test-key");
  vi.spyOn(console, "error").mockImplementation(() => {});
  upstream(() => sse("pong"));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const routes = { chat, council, study, memory, speak, transcribe };

describe("every API route", () => {
  for (const [name, post] of Object.entries(routes)) {
    it(`${name}: refuses other websites and unlabelled requests`, async () => {
      expect((await post(req(`/api/${name}`, {}, { origin: "https://evil.example" }))).status).toBe(403);
      expect((await post(req(`/api/${name}`, {}, { "sec-fetch-site": "cross-site" }))).status).toBe(403);
      const bare = new NextRequest(`https://${HOST}/api/${name}`, { method: "POST", body: "{}", headers: { host: HOST } });
      expect((await post(bare)).status).toBe(403);
      expect(calls).toHaveLength(0);
    });

    it(`${name}: survives malformed bodies without calling the provider`, async () => {
      for (const bad of ["", "null", "[]", "{", '"x"', "{}"]) {
        const r = await post(req(`/api/${name}`, bad, { "x-real-ip": `m${bad}`.replace(/[^\w]/g, "") + bad.length }));
        expect(r.status, `${name} ${bad}`).toBeLessThan(500);
      }
      expect(calls).toHaveLength(0);
    });

    it(`${name}: limits a flood per visitor, not for everyone`, async () => {
      const limit = LIMITS[name as keyof typeof LIMITS];
      let last = 0;
      for (let i = 0; i <= limit; i++) last = (await post(req(`/api/${name}`, "{}"))).status;
      expect(last).toBe(429);
      expect((await post(req(`/api/${name}`, "{}", { "x-real-ip": "2.2.2.2" }))).status).not.toBe(429);
    });
  }

  it("refuses oversized bodies", async () => {
    expect((await speak(req("/api/speak", { text: "a".repeat(200_000) }))).status).toBe(413);
  });
});

describe("chat", () => {
  it("streams thinking, text and usage, ending with done", async () => {
    const ev = await events(await chat(req("/api/chat", ask())));
    expect(ev.map((e) => e.t)).toEqual(["meta", "r", "c", "usage", "done"]);
    expect(ev[2].d).toBe("pong");
  });

  it.each([["leviathan", "openai/gpt-oss-120b"], ["viper", "qwen/qwen3.8-27b"], ["sprite", "openai/gpt-oss-20b"]])("honours the chosen head %s", async (headId, model) => {
    for (const mode of [{ auto: false, web: false }, { auto: true, web: true }, {}]) {
      calls = [];
      await (await chat(req("/api/chat", ask({ headId, ...mode })))).text();
      expect(calls.map((c) => c.body.model)).toEqual([model]);
    }
  });

  it("switches heads when one is rate limited, without leaking provider details", async () => {
    upstream((_u, b) => (b.model === "openai/gpt-oss-120b" ? limited() : sse("ok")));
    const text = await (await chat(req("/api/chat", ask()))).text();
    expect(text).toContain('"head":"sprite"');
    expect(text).toContain('"d":"ok"');
    expect(text).not.toContain("org_SECRET123");
  });

  it("does not switch heads when auto-switch is off", async () => {
    upstream(limited);
    const ev = await events(await chat(req("/api/chat", ask({ auto: false }))));
    expect(calls).toHaveLength(1);
    expect(ev.at(-2)).toMatchObject({ t: "err", error: expect.stringContaining("resting") });
  });

  it("only offers web search when it is on and the head supports it", async () => {
    await (await chat(req("/api/chat", ask({ web: true })))).text();
    await (await chat(req("/api/chat", ask({ web: false })))).text();
    expect(calls[0].body.tools).toEqual([{ type: "browser_search" }]);
    expect(calls[1].body.tools).toBeUndefined();
  });

  it("keeps a very long chat within the provider limit and says what was left out", async () => {
    const messages = Array.from({ length: 29 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `m${i} ` + "word ".repeat(600) }));
    const ev = await events(await chat(req("/api/chat", ask({ messages }))));
    const sent = calls[0].body.messages as { role: string; content: string }[];
    expect(sent.reduce((n, m) => n + m.content.length, 0) / 4).toBeLessThan(6500);
    expect(sent.at(-1)!.content).toContain("m28 ");
    expect(sent[1].role).toBe("user");
    expect(ev[0].dropped).toBeGreaterThan(0);
  });

  it("asks for short spoken replies in a voice call", async () => {
    await (await chat(req("/api/chat", ask({ voice: true })))).text();
    expect((calls[0].body.messages as { content: string }[])[0].content).toContain("LIVE VOICE CALL");
  });

  it("tolerates hostile persona and memory values", async () => {
    const r = await chat(req("/api/chat", ask({ persona: { name: 5, personality: "x", title: {} }, memory: "nope", personaId: 9, lang: [] })));
    expect((await events(r)).at(-1)).toEqual({ t: "done" });
  });
});

describe("council", () => {
  it("asks all three heads, then a judge", async () => {
    const ev = await events(await council(req("/api/council", ask())));
    expect(calls).toHaveLength(4);
    expect(new Set(calls.slice(0, 3).map((c) => c.body.model)).size).toBe(3);
    expect(ev.filter((e) => e.t === "hdone")).toHaveLength(3);
    expect(ev.some((e) => e.t === "c" && e.d === "pong")).toBe(true);
  });

  it("still answers when two heads fail", async () => {
    upstream((_u, b) => (b.model === "qwen/qwen3.8-27b" ? sse("only viper") : limited()));
    const text = await (await council(req("/api/council", ask()))).text();
    expect(text).toContain("only viper");
    expect(text).not.toContain("org_SECRET123");
  });
});

describe("study", () => {
  const answer = (o: object) => () => Response.json({ choices: [{ message: { content: JSON.stringify(o) } }] });
  it("builds flashcards and drops malformed ones", async () => {
    upstream(answer({ cards: [{ front: "Q", back: "A" }, { front: "" }] }));
    const j = await (await study(req("/api/study", { action: "flashcards", material: "cells", count: "x" }))).json();
    expect(j.data.cards).toEqual([{ front: "Q", back: "A" }]);
  });
  it("keeps the right quiz answer after shuffling", async () => {
    upstream(answer({ questions: [{ question: "2+2?", options: ["1", "2", "3", "4"], answer: 3, explanation: "" }] }));
    const q = (await (await study(req("/api/study", { action: "quiz", material: "maths" }))).json()).data.questions[0];
    expect(q.options[q.answer]).toBe("4");
  });
  it("rejects unknown actions, including inherited names", async () => {
    for (const action of ["nope", "constructor", "__proto__"]) expect((await study(req("/api/study", { action, material: "x" }))).status).toBe(400);
  });
  it("only accepts real image data for photos", async () => {
    expect((await study(req("/api/study", { action: "ocr", image: "https://evil.example/x.png" }))).status).toBe(400);
  });
});

describe("memory and voice", () => {
  it("never stores secrets", async () => {
    upstream(() => Response.json({ choices: [{ message: { content: JSON.stringify({ facts: ["User's password is x", "User likes tea"] }) } }] }));
    expect((await (await memory(req("/api/memory", { text: "I like tea" }))).json()).facts).toEqual(["User likes tea"]);
  });

  it("returns playable audio with a corrected WAV header", async () => {
    const wav = new Uint8Array(100);
    wav.set(new TextEncoder().encode("RIFF"), 0);
    wav.set(new TextEncoder().encode("WAVEfmt "), 8);
    new DataView(wav.buffer).setUint32(16, 16, true);
    wav.set(new TextEncoder().encode("data"), 36);
    upstream(() => new Response(wav));
    const r = await speak(req("/api/speak", { text: "hello", voice: "troy" }));
    const v = new DataView(await r.arrayBuffer());
    expect(r.headers.get("content-type")).toBe("audio/wav");
    expect([v.getUint32(4, true), v.getUint32(40, true)]).toEqual([92, 56]);
  });

  it("hides provider details when a voice fails", async () => {
    upstream(limited);
    const r = await speak(req("/api/speak", { text: "hello" }));
    expect(r.status).toBe(429);
    expect(await r.text()).not.toContain("org_SECRET123");
  });

  it("transcribes a recording, and treats silence as nothing heard", async () => {
    const form = () => {
      const f = new FormData();
      f.append("audio", new Blob(["x".repeat(50)], { type: "audio/webm" }), "a.webm");
      f.append("lang", "hi");
      return f;
    };
    upstream(() => Response.json({ text: " namaste " }));
    expect(await (await transcribe(req("/api/transcribe", form()))).json()).toEqual({ text: "namaste" });
    upstream(() => Response.json({}, { status: 400 }));
    expect(await (await transcribe(req("/api/transcribe", form()))).json()).toEqual({ text: "" });
  });
});
