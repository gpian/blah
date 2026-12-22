import { describe, expect, it } from "vitest";
import { Docs, LockTimeout, MemoryStore, PreconditionFailed, withLock } from "../src/store.ts";

describe("conditional writes", () => {
  it("creates once and replaces only the version that was read", async () => {
    const s = new MemoryStore();
    const etag = await s.put("a", "1", { ifAbsent: true });
    await expect(s.put("a", "2", { ifAbsent: true })).rejects.toThrow(PreconditionFailed);
    await s.put("a", "2", { ifMatch: etag });
    await expect(s.put("a", "3", { ifMatch: etag })).rejects.toThrow(PreconditionFailed);
    await expect(s.put("missing", "3", { ifMatch: etag })).rejects.toThrow(PreconditionFailed);
  });
});

describe("Docs.list", () => {
  it("fetches only documents that changed", async () => {
    const s = new MemoryStore();
    const docs = new Docs<{ n: number }>(s, "d/");
    await docs.put("a", { n: 1 });
    await docs.put("b", { n: 2 });
    await docs.list();
    const fetched: string[] = [];
    const get = s.get.bind(s);
    s.get = (k) => (fetched.push(k), get(k));
    await docs.put("b", { n: 3 });
    expect(await docs.list()).toEqual([{ n: 1 }, { n: 3 }]);
    expect(fetched).toEqual(["d/b.json"]);
    await docs.delete("a");
    expect(await docs.list()).toEqual([{ n: 3 }]);
  });
});

describe("withLock", () => {
  const opts = { leaseMs: 10_000, waitMs: 5_000 };

  it("runs holders one at a time", async () => {
    const s = new MemoryStore();
    let active = 0;
    let max = 0;
    await Promise.all(
      Array.from({ length: 4 }, () =>
        withLock(s, "l", opts, async () => {
          max = Math.max(max, ++active);
          await new Promise((r) => setTimeout(r, 5));
          active--;
        }),
      ),
    );
    expect(max).toBe(1);
    expect(await s.get("l")).toBeUndefined();
  });

  it("releases after an error, takes over dead leases, and gives up on live ones", async () => {
    const s = new MemoryStore();
    await expect(withLock(s, "l", opts, async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    await s.put("l", JSON.stringify({ owner: "dead", expires: Date.now() - 1 }));
    expect(await withLock(s, "l", opts, async () => "ok")).toBe("ok");
    await s.put("l", JSON.stringify({ owner: "alive", expires: Date.now() + 60_000 }));
    await expect(withLock(s, "l", { ...opts, waitMs: 0 }, async () => "no")).rejects.toThrow(LockTimeout);
  });
});
