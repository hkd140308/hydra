"use client";

import { useCallback, useRef } from "react";
import { useHydra, uid, type Message, type Usage } from "./store";
import { useLive } from "./live";
import { sfx } from "./sfx";

/** Streams a reply from /api/chat into the store. */
export function useChatEngine() {
  const abortRef = useRef<AbortController | null>(null);

  const run = useCallback(async (chatId: string) => {
    const st = useHydra.getState();
    const chat = st.chats.find((c) => c.id === chatId);
    if (!chat) return;
    const history = chat.messages
      .filter((m) => !m.error && m.content.trim())
      .map((m) => ({ role: m.role, content: m.content }));

    const reply: Message = { id: uid(), role: "assistant", content: "", reasoning: "", createdAt: Date.now() };
    st.addMessage(chatId, reply);

    const live = useLive.getState();
    live.setStreaming(chatId);
    live.setMode("thinking");

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let gotContent = false;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history,
          headId: st.settings.headId,
          personaId: chat.personaId,
          lang: st.settings.lang,
          auto: st.settings.auto,
        }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) throw new Error((await res.text()) || `Request failed (${res.status})`);

      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let pendingC = "";
      let pendingR = "";
      let raf = 0;
      const flush = () => {
        raf = 0;
        if (!pendingC && !pendingR) return;
        const c = pendingC;
        const r = pendingR;
        pendingC = pendingR = "";
        useHydra.getState().patchMessage(chatId, reply.id, (m) => ({
          content: m.content + c,
          reasoning: (m.reasoning ?? "") + r,
        }));
      };
      const schedule = () => {
        if (!raf) raf = requestAnimationFrame(flush);
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.t === "meta") {
            useHydra.getState().patchMessage(chatId, reply.id, { headId: ev.head });
            if (ev.limits) useHydra.getState().setLimits(ev.limits);
          } else if (ev.t === "r") {
            pendingR += ev.d;
            schedule();
          } else if (ev.t === "c") {
            if (!gotContent) {
              gotContent = true;
              useLive.getState().setMode("streaming");
            }
            pendingC += ev.d;
            useLive.getState().setLevel(Math.min(1, 0.35 + Math.random() * 0.65));
            schedule();
          } else if (ev.t === "usage") {
            const u: Usage = {
              prompt: ev.prompt,
              completion: ev.completion,
              reasoning: ev.reasoning,
              completionTime: ev.completionTime,
              firstTokenMs: ev.firstTokenMs,
              totalMs: ev.totalMs,
            };
            useHydra.getState().patchMessage(chatId, reply.id, { usage: u });
            useHydra.getState().recordUsage(u);
          } else if (ev.t === "err") {
            useHydra.getState().patchMessage(chatId, reply.id, { error: ev.error });
          }
        }
      }
      if (raf) cancelAnimationFrame(raf);
      flush();
      sfx("done");
    } catch (e) {
      if (!ctrl.signal.aborted) {
        useHydra.getState().patchMessage(chatId, reply.id, {
          error: e instanceof Error ? e.message : "Something went wrong",
        });
        sfx("error");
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
    async (text: string) => {
      const st = useHydra.getState();
      let chatId = st.activeId;
      if (!chatId || !st.chats.some((c) => c.id === chatId)) chatId = st.newChat();
      st.addMessage(chatId, { id: uid(), role: "user", content: text, createdAt: Date.now() });
      sfx("send");
      return run(chatId);
    },
    [run],
  );

  /** Re-run the answer to the user message at or before msgId. */
  const regenerate = useCallback(
    async (chatId: string, assistantMsgId: string) => {
      const chat = useHydra.getState().chats.find((c) => c.id === chatId);
      if (!chat) return;
      const i = chat.messages.findIndex((m) => m.id === assistantMsgId);
      const prevUser = chat.messages.slice(0, i).reverse().find((m) => m.role === "user");
      if (!prevUser) return;
      useHydra.getState().truncateAfter(chatId, prevUser.id);
      return run(chatId);
    },
    [run],
  );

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

  return { send, regenerate, editAndResend, stop };
}
