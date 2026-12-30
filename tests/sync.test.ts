import { beforeEach, describe, expect, it, vi } from "vitest";

// A tiny in-memory Supabase with per-user rows, standing in for row-level security.
const h = vi.hoisted(() => ({ uid: "", db: { chats: {}, user_settings: {}, study_decks: {}, lab_items: {} } as Record<string, Record<string, Record<string, unknown>[]>> }));
vi.mock("@/lib/supabase", () => ({
  enabledProviders: async () => ({}),
  supabase: () => ({
    from: (table: string) => {
      const rows = () => (h.db[table][h.uid] ??= []);
      const key = table === "user_settings" ? "user_id" : "id";
      return {
        select: () => ({ order: async () => ({ data: structuredClone(rows()), error: null }), maybeSingle: async () => ({ data: structuredClone(rows()[0] ?? null), error: null }) }),
        upsert: async (v: Record<string, unknown> | Record<string, unknown>[]) => {
          for (const r of [v].flat()) h.db[table][h.uid] = [...rows().filter((x) => x[key] !== r[key]), structuredClone(r)];
          return { error: null };
        },
        delete: () => ({ in: async (_: string, ids: string[]) => ((h.db[table][h.uid] = rows().filter((x) => !ids.includes(x.id as string))), { error: null }) }),
      };
    },
  }),
}));

const disk = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v), removeItem: (k: string) => void disk.delete(k) });

const { useHydra } = await import("@/lib/store");
const { useStudy } = await import("@/lib/study");
const { createDoc, useLab } = await import("@/lib/lab");
const { eraseEverything, startSync, stopSync } = await import("@/lib/sync");

const settle = () => new Promise((r) => setTimeout(r, 260));
const signIn = async (uid: string) => {
  h.uid = uid;
  await startSync(uid);
  await settle();
};
const chatWith = (id: string, t = Date.now()) => ({ id, title: id, personaId: "hydra", createdAt: t, updatedAt: t, messages: [{ id: "m", role: "user" as const, content: id, createdAt: t }] });
const cloud = (uid: string) => JSON.stringify(Object.values(h.db).map((t) => t[uid] ?? []));

beforeEach(async () => {
  await stopSync({ clearLocal: true });
  h.db = { chats: {}, user_settings: {}, study_decks: {}, lab_items: {} };
  disk.clear();
});

const fillAsAsha = () => {
  useHydra.setState({ chats: [chatWith("asha-chat")] });
  useHydra.getState().setSettings({ memories: [{ id: "f", text: "asha-secret", createdAt: 0 }], customPersonas: [{ id: "asha-persona" } as never] });
  createDoc("asha-document text", "asha-document");
};

describe("two people sharing one device", () => {
  it("sign out, then someone else signs in: nothing crosses over", async () => {
    await signIn("asha");
    fillAsAsha();
    await stopSync({ clearLocal: true });
    expect(JSON.stringify([useHydra.getState().chats, useHydra.getState().settings])).not.toContain("asha");
    expect(useLab.getState().items).toEqual([]);
    await signIn("bilal");
    expect(cloud("bilal")).not.toContain("asha-");
    expect(cloud("asha")).toContain("asha-secret");
    expect(cloud("asha")).toContain("asha-chat");
    expect(cloud("asha")).toContain("asha-document");
  });

  it("session expired without signing out: the next person still gets nothing", async () => {
    await signIn("asha");
    fillAsAsha();
    await stopSync({ clearLocal: false });
    await signIn("bilal");
    expect(cloud("bilal")).not.toContain("asha-");
    expect(cloud("asha")).toContain("asha-secret");
  });
});

describe("one person", () => {
  it("guest chats and memories join the account on first sign-in", async () => {
    fillAsAsha();
    await signIn("asha");
    expect(cloud("asha")).toContain("asha-chat");
    expect(cloud("asha")).toContain("asha-secret");
  });

  it("a chat deleted on another device stays deleted here", async () => {
    useHydra.setState({ chats: [chatWith("a"), chatWith("b")] });
    await signIn("asha");
    await stopSync({ clearLocal: false }); // page closed
    h.db.chats.asha = h.db.chats.asha.filter((c) => c.id !== "a"); // deleted on the phone
    await signIn("asha");
    expect(useHydra.getState().chats.map((c) => c.id)).toEqual(["b"]);
    expect(cloud("asha")).not.toContain('"title":"a"');
    expect(useStudy.getState().decks).toEqual([]);
  });

  it("private chats never reach the account or the disk", async () => {
    await signIn("asha");
    useHydra.setState({ chats: [{ ...chatWith("secret-chat"), private: true }, chatWith("normal")] });
    await stopSync({ clearLocal: false });
    const { flushStorage } = await import("@/lib/storage");
    flushStorage();
    expect(cloud("asha")).toContain("normal");
    expect(cloud("asha") + [...disk.values()].join()).not.toContain("secret-chat");
  });

  it("erase everything removes the cloud copies too", async () => {
    fillAsAsha();
    await signIn("asha");
    expect(cloud("asha")).toContain("asha-document");
    await eraseEverything();
    expect(cloud("asha")).not.toContain("asha-");
  });
});
