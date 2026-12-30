"use client";

import { useCallback, useRef } from "react";
import { useHydra, uid, type Council, type Message, type ToolStep, type Usage } from "./store";
import { useLive } from "./live";
import { sfx } from "./sfx";
import { HEADS } from "./models";
import { councilSetting } from "./store";
import { needsCouncil, upToLastQuestion } from "./autoCouncil";
import { maybeRemember, memoriesFor } from "./memory";
import { reactCreature } from "./live";

/** For a user-made persona, send its description so the server can play it. */
function customPersonaPayload(id: string) {
  const p = (useHydra.getState().settings.customPersonas ?? []).find((x) => x.id === id);
  return p ? { name: p.name, emoji: p.emoji, title: p.title, personality: p.personality } : null;
}

/** Streams a reply (normal or Council Mode) from the API into the store. */
export function useChatEngine() {
  const abortRef = useRef<AbortController | null>(null);

  const run = useCallback(async (chatId: string, opts: { voice?: boolean; askAll?: boolean } = {}) => {
    const st = useHydra.getState();
    const chat = st.chats.find((c) => c.id === chatId);
    if (!chat) return;
    const history = (opts.askAll ? upToLastQuestion(chat.messages) : chat.messages)
      .filter((m) => !m.error && m.content.trim())
      .map((m) => ({ role: m.role, content: m.content }));

    const mode = councilSetting(st.settings.council);
    const lastUser = [...chat.messages].reverse().find((m) => m.role === "user")?.content ?? "";
    // Voice calls always use one head: a debate would be too slow for a conversation.
    const councilOn = !opts.voice && (opts.askAll || mode === "on" || (mode === "auto" && needsCouncil(lastUser)));
    const memories = memoriesFor(lastUser, chat);
    const now = Date.now();
    const reply: Message = {
      id: uid(),
      role: "assistant",
      content: "",
      reasoning: "",
      createdAt: now,
      ...(memories.length ? { memories: memories.map(({ id, text }) => ({ id, text })) } : {}),
      ...(councilOn
        ? {
            council: {
              phase: "debating",
              auto: !opts.askAll && mode === "auto",
              ...(opts.askAll ? { asked: true } : {}),
              heads: Object.fromEntries(HEADS.map((h) => [h.id, { status: "waiting", content: "", startedAt: now }])),
            } satisfies Council,
          }
        : {}),
    };
    st.addMessage(chatId, reply);

    const live = useLive.getState();
    live.setStreaming(chatId);
    live.setMode("thinking");

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let gotContent = false;

    // Batch streamed text into one store update per animation frame.
    let pendingC = "";
    let pendingR = "";
    const pendingH: Record<string, string> = {};
    let raf = 0;
    const patch = (fn: (m: Message) => Partial<Message>) => useHydra.getState().patchMessage(chatId, reply.id, fn);
    const patchHead = (h: string, p: Partial<Council["heads"][string]>) =>
      patch((m) =>
        m.council ? { council: { ...m.council, heads: { ...m.council.heads, [h]: { ...m.council.heads[h], ...p } } } } : {},
      );
    const flush = () => {
      raf = 0;
      const c = pendingC;
      const r = pendingR;
      const hs = Object.entries(pendingH).filter(([, v]) => v);
      if (!c && !r && !hs.length) return;
      pendingC = pendingR = "";
      for (const [k] of hs) pendingH[k] = "";
      patch((m) => {
        const next: Partial<Message> = {};
        if (c) next.content = m.content + c;
        if (r) next.reasoning = (m.reasoning ?? "") + r;
        if (hs.length && m.council) {
          const heads = { ...m.council.heads };
          for (const [h, d] of hs) heads[h] = { ...heads[h], status: "answering", content: heads[h].content + d };
          next.council = { ...m.council, heads };
        }
        return next;
      });
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(flush);
    };
    const record = (u: Usage) => useHydra.getState().recordUsage(u);
    const toUsage = (e: Record<string, unknown>): Usage => ({
      prompt: Number(e.prompt ?? 0),
      completion: Number(e.completion ?? 0),
      reasoning: Number(e.reasoning ?? 0),
      completionTime: (e.completionTime as number) ?? null,
      firstTokenMs: (e.firstTokenMs as number) ?? null,
      totalMs: Number(e.totalMs ?? 0),
    });

    try {
      const res = await fetch(councilOn ? "/api/council" : "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history.slice(-30), // the server reads at most 30
          headId: st.settings.headId,
          personaId: chat.personaId,
          persona: customPersonaPayload(chat.personaId),
          memory: memories.map((m) => m.text),
          lang: st.settings.lang,
          auto: st.settings.auto,
          web: st.settings.web !== false,
          voice: !!opts.voice,
        }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => null);
        throw new Error(j?.error ?? `Hydra couldn't answer (error ${res.status}). Please try again.`);
      }

      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let finished = false;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          switch (ev.t) {
            case "done":
              finished = true;
              break;
            case "meta":
              patch((m) => ({
                headId: ev.head,
                ...(ev.dropped ? { dropped: ev.dropped } : {}),
                ...(m.council ? { council: { ...m.council, phase: "judging" } } : {}),
              }));
              if (ev.limits) useHydra.getState().setLimits(ev.limits);
              break;
            case "r":
              pendingR += ev.d;
              schedule();
              break;
            case "c":
              if (!gotContent) {
                gotContent = true;
                useLive.getState().setMode("streaming");
                patch(() => ({ searching: false }));
              }
              pendingC += ev.d;
              useLive.getState().setLevel(Math.min(1, 0.35 + Math.random() * 0.65));
              schedule();
              break;
            case "tool": {
              const step = ev.step as ToolStep;
              flush();
              patch((m) => ({ searching: !gotContent, tools: [...(m.tools ?? []), step] }));
              break;
            }
            case "usage": {
              const u = toUsage(ev);
              patch(() => ({ usage: u }));
              record(u);
              break;
            }
            // ── Council events ──
            case "h":
              patchHead(ev.h, {
                status: ev.e === "thinking" ? "thinking" : "waiting",
                ...(ev.e === "start" ? { startedAt: Date.now() } : {}),
              });
              break;
            case "hc":
              pendingH[ev.h] = (pendingH[ev.h] ?? "") + ev.d;
              useLive.getState().setLevel(Math.min(1, 0.25 + Math.random() * 0.5));
              schedule();
              break;
            case "hdone": {
              flush();
              const u = ev.usage ? toUsage(ev.usage) : null;
              patchHead(ev.h, { status: "done", rank: ev.rank, ms: ev.ms, usage: u });
              if (u) record(u);
              sfx("click");
              break;
            }
            case "herr":
              flush();
              patchHead(ev.h, { status: "error", error: ev.error });
              break;
            case "err":
              patch(() => ({ error: ev.error }));
              break;
          }
        }
      }
      if (raf) cancelAnimationFrame(raf);
      flush();
      // The server always ends with "done": without it the connection was cut mid-answer.
      if (!finished) patch((m) => (m.error ? {} : { error: "The connection dropped before Hydra finished. Tap regenerate to try again." }));
      patch((m) => ({ searching: false, ...(m.council ? { council: { ...m.council, phase: "done" } } : {}) }));
      sfx("done");
      reactCreature(useHydra.getState().chats.find((c) => c.id === chatId)?.messages.find((m) => m.id === reply.id)?.error ? "shake" : "happy");
    } catch (e) {
      if (raf) cancelAnimationFrame(raf);
      flush();
      patch((m) => ({
        searching: false,
        ...(m.council ? { council: { ...m.council, phase: "done" } } : {}),
        ...(ctrl.signal.aborted ? {} : { error: e instanceof Error ? e.message : "Something went wrong" }),
      }));
      if (!ctrl.signal.aborted) {
        sfx("error");
        reactCreature("shake");
      }
    } finally {
      abortRef.current = null;
      const l = useLive.getState();
      l.setStreaming(null);
      l.setLevel(0);
      if (l.mode !== "speaking") l.setMode("idle");
    }
    return reply.id;
  }, []);

  const send = useCallback(
    async (text: string, opts: { voice?: boolean } = {}) => {
      const st = useHydra.getState();
      let chatId = st.activeId;
      if (!chatId || !st.chats.some((c) => c.id === chatId)) chatId = st.newChat();
      st.addMessage(chatId, { id: uid(), role: "user", content: text, createdAt: Date.now() });
      if (!opts.voice) sfx("send");
      reactCreature("nod");
      void maybeRemember(text, useHydra.getState().chats.find((c) => c.id === chatId));
      return run(chatId, opts);
    },
    [run],
  );

  /** Re-run the answer to the user message before this assistant message. */
  const regenerate = useCallback(
    async (chatId: string, assistantMsgId: string) => {
      const chat = useHydra.getState().chats.find((c) => c.id === chatId);
      if (!chat) return;
      const i = chat.messages.findIndex((m) => m.id === assistantMsgId);
      const prevUser = chat.messages.slice(0, i).reverse().find((m) => m.role === "user");
      if (!prevUser) return;
      // A second opinion is redone on its own: the first answer above it stays.
      if (chat.messages[i].council?.asked) {
        useHydra.getState().truncateAfter(chatId, chat.messages[i - 1].id);
        return run(chatId, { askAll: true });
      }
      useHydra.getState().truncateAfter(chatId, prevUser.id);
      return run(chatId);
    },
    [run],
  );

  /** Second opinion: all three heads answer the last question again, below the first answer. */
  const askAll = useCallback((chatId: string) => run(chatId, { askAll: true }), [run]);

  /** Edit a user message and re-ask from there. */
  const editAndResend = useCallback(
    async (chatId: string, userMsgId: string, text: string) => {
      const s = useHydra.getState();
      s.patchMessage(chatId, userMsgId, { content: text });
      s.truncateAfter(chatId, userMsgId);
      return run(chatId);
    },
    [run],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  return { send, regenerate, askAll, editAndResend, stop };
}
