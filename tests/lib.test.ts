import { describe, expect, it } from "vitest";
import { deletedElsewhere, forget, mergeSettings, withoutPersonalData } from "@/lib/merge";
import { estimateTokens, fitHistory } from "@/lib/llm";
import { needsCouncil, upToLastQuestion } from "@/lib/autoCouncil";
import { withCitations } from "@/lib/cite";
import { buildDocument, isPreviewable } from "@/lib/code";
import { dayKey, type Settings } from "@/lib/store";

const fact = (id: string) => ({ id, text: id, createdAt: 0 });
const settings = (p: Partial<Settings> = {}) =>
  ({ headId: "viper", theme: "gold", sound: true, personaId: "hydra", aiVoice: {}, ...p }) as Settings;

describe("account data", () => {
  it("signing out removes everything personal but keeps device preferences", () => {
    const s = withoutPersonalData(
      settings({ memories: [fact("a")], customPersonas: [{ id: "p" } as never], personaId: "p", progress: { xp: 9 } as never, forgotten: ["z"], aiVoice: { p: "troy" } }),
    );
    expect(s).toMatchObject({ memories: [], customPersonas: [], forgotten: [], aiVoice: {}, personaId: "hydra", theme: "gold", headId: "viper" });
    expect(s.progress).toBeUndefined();
  });

  it("a memory deleted on one device is not restored by another", () => {
    const laptop = settings({ memories: [fact("keep")], forgotten: ["gone"] });
    const phone = settings({ memories: [fact("keep"), fact("gone")] });
    expect(mergeSettings(phone, laptop).memories!.map((m) => m.id)).toEqual(["keep"]);
    expect(mergeSettings(laptop, phone).memories!.map((m) => m.id)).toEqual(["keep"]);
  });

  it("guest memories still join the account", () => {
    expect(mergeSettings(settings({ memories: [fact("guest")] }), { memories: [fact("cloud")] }).memories).toHaveLength(2);
  });

  it("recognises chats deleted elsewhere, but keeps new or edited ones", () => {
    const last = { uid: "u", at: 100, ids: ["c"] };
    expect(deletedElsewhere({ id: "c", updatedAt: 50 }, "u", last)).toBe(true);
    expect(deletedElsewhere({ id: "c", updatedAt: 150 }, "u", last)).toBe(false);
    expect(deletedElsewhere({ id: "new", updatedAt: 50 }, "u", last)).toBe(false);
    expect(deletedElsewhere({ id: "c", updatedAt: 50 }, "other", last)).toBe(false);
    expect(deletedElsewhere({ id: "c", updatedAt: 50 }, "u", null)).toBe(false);
  });

  it("keeps a bounded list of deleted ids", () => {
    expect(forget(Array.from({ length: 500 }, (_, i) => `${i}`), ["x"])).toHaveLength(500);
  });
});

describe("long chats", () => {
  it("always keeps the latest message, even when it alone is over budget", () => {
    const { messages, dropped } = fitHistory([{ role: "user", content: "old" }, { role: "user", content: "x".repeat(90_000) }], 0);
    expect([messages.length, dropped]).toEqual([1, 1]);
  });
  it("sends short chats whole", () => {
    expect(fitHistory([{ role: "user", content: "a" }, { role: "assistant", content: "b" }, { role: "user", content: "c" }], 700).dropped).toBe(0);
  });
  it("counts Hindi as costlier than English", () => {
    expect(estimateTokens("नमस्ते दुनिया")).toBeGreaterThan(estimateTokens("hello, world."));
  });
});

describe("existing behaviour", () => {
  it("convenes the council for decisions, not greetings", () => {
    expect(needsCouncil("Should I learn Rust or Go first?")).toBe(true);
    expect(needsCouncil("hello")).toBe(false);
    expect(needsCouncil("What is the capital of France?")).toBe(false);
  });
  it("turns search markers into numbered sources", () => {
    const r = withCitations("Fact【0†L1-L2】.", [{ index: 0, kind: "open", results: [{ title: "T", url: "https://www.a.com/x" }] }]);
    expect(r.text).toContain('[1](https://www.a.com/x "cite")');
    expect(r.sources[0].host).toBe("a.com");
  });
  it("builds one runnable page from separate code blocks", () => {
    const md = "```html\n<h1>Hi</h1>\n```\n```css\nh1{color:red}\n```\n```js\nlet a=1\n```";
    expect(isPreviewable(md)).toBe(true);
    const doc = buildDocument(md);
    for (const part of ["<h1>Hi</h1>", "h1{color:red}", "let a=1"]) expect(doc).toContain(part);
  });
  it("uses the local calendar day for streaks", () => {
    expect(dayKey(new Date(2026, 0, 5, 1, 0))).toBe("2026-01-05");
  });
});

describe("Ask all three heads", () => {
  const m = (role: string, content: string) => ({ role, content });
  it("hides the first answer from the heads but keeps the earlier conversation", () => {
    const chat = [m("user", "q1"), m("assistant", "a1"), m("user", "q2"), m("assistant", "a2")];
    expect(upToLastQuestion(chat).map((x) => x.content)).toEqual(["q1", "a1", "q2"]);
    expect(chat).toHaveLength(4); // the chat itself is untouched
  });
  it("also hides an earlier second opinion when it is redone", () => {
    expect(upToLastQuestion([m("user", "q"), m("assistant", "a"), m("assistant", "council")])).toHaveLength(1);
    expect(upToLastQuestion([])).toEqual([]);
  });
});
