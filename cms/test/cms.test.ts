import { describe, expect, it } from "vitest";
import { input, setup } from "./helpers.ts";

const page = input({ title: "Pricing", path: "pricing", body: "# Plans\n\nTen dollars" });

describe("pages", () => {
  it("go live on publish, not on save, and disappear on unpublish", async () => {
    const { cms, live } = await setup();
    const p = await cms.createPage(page, "a");
    expect(p.status).toBe("draft");
    expect(await live("pricing/index.html")).toBeUndefined();

    expect((await cms.publishPage(p.id, "a")).status).toBe("published");
    expect(await live("pricing/index.html")).toContain("Ten dollars");

    const edited = await cms.savePage(p.id, { ...page, body: "Twelve dollars" }, 1, "b");
    expect(edited.status).toBe("changed");
    await cms.rebuild();
    expect(await live("pricing/index.html")).toContain("Ten dollars");

    await cms.publishPage(p.id, "b");
    expect(await live("pricing/index.html")).toContain("Twelve dollars");
    expect((await cms.unpublishPage(p.id)).status).toBe("draft");
    expect(await live("pricing/index.html")).toBeUndefined();
  });

  it("rejects a save based on an old version", async () => {
    const { cms } = await setup();
    const p = await cms.createPage(page, "a");
    await cms.savePage(p.id, { ...page, title: "First" }, 1, "a");
    await expect(cms.savePage(p.id, { ...page, title: "Second" }, 1, "b")).rejects.toMatchObject({ status: 409 });
    expect((await cms.getPage(p.id)).title).toBe("First");
  });

  it("keeps paths unique, even when two are created at once, and frees them", async () => {
    const { cms } = await setup();
    const results = await Promise.allSettled([cms.createPage(page, "a"), cms.createPage(page, "b")]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    const [p] = (await cms.listPages()).filter((x) => x.path === "pricing");
    await cms.savePage(p!.id, { ...page, path: "plans" }, 1, "a");
    const other = await cms.createPage(page, "b");
    await cms.deletePage(other.id);
    await cms.createPage(page, "c");
  });

  it("redirects from the old address when a live page moves, without loops when it moves back", async () => {
    const { cms, live } = await setup();
    const p = await cms.createPage(page, "a");
    await cms.publishPage(p.id, "a");
    await cms.savePage(p.id, { ...page, path: "plans" }, 1, "a");
    await cms.publishPage(p.id, "a");
    expect(await live("pricing/index.html")).toContain("url=/plans/");
    await cms.savePage(p.id, page, 2, "a");
    await cms.publishPage(p.id, "a");
    expect(await live("pricing/index.html")).toContain("Ten dollars");
    expect((await cms.getSettings()).redirects).toEqual([{ from: "plans", to: "/pricing/" }]);
  });

  it("does not publish over a page that is still live at the same path", async () => {
    const { cms } = await setup();
    const a = await cms.createPage(page, "a");
    await cms.publishPage(a.id, "a");
    await cms.savePage(a.id, { ...page, path: "plans" }, 1, "a");
    const b = await cms.createPage({ ...page, title: "New" }, "b");
    await expect(cms.publishPage(b.id, "b")).rejects.toMatchObject({ status: 409 });
    await cms.publishPage(a.id, "a");
    await cms.publishPage(b.id, "b");
  });

  it("deletes the page, its live copy and its path", async () => {
    const { cms, live, content } = await setup();
    const p = await cms.createPage(page, "a");
    await cms.publishPage(p.id, "a");
    await cms.deletePage(p.id);
    expect(await live("pricing/index.html")).toBeUndefined();
    expect((await content.list("")).filter((e) => e.key.includes(p.id) || e.key.includes("pricing"))).toEqual([]);
    await expect(cms.getPage(p.id)).rejects.toMatchObject({ status: 404 });
  });

  it("keeps every saved revision", async () => {
    const { cms } = await setup();
    const p = await cms.createPage(page, "a");
    await cms.savePage(p.id, { ...page, title: "Renamed" }, 1, "b");
    const revs = await cms.listRevisions(p.id);
    expect(revs.map((r) => [r.version, r.title, r.updatedBy])).toEqual([[2, "Renamed", "b"], [1, "Pricing", "a"]]);
    expect((await cms.getRevision(p.id, revs[1]!.versionId)).title).toBe("Pricing");
  });
});

describe("publishing", () => {
  it("serializes concurrent publishes so none is lost", async () => {
    const { cms, live } = await setup();
    const ids = await Promise.all(["a", "b", "c", "d"].map(async (x) => (await cms.createPage({ ...page, path: x }, "u")).id));
    await Promise.all(ids.map((id) => cms.publishPage(id, "u")));
    for (const x of ["a", "b", "c", "d"]) expect(await live(`${x}/index.html`)).toBeDefined();
    expect((await live("sitemap.xml"))!.match(/\/[abcd]\//g)).toHaveLength(4);
  });

  it("uploads only what changed and repairs a damaged site", async () => {
    const { cms, site, live } = await setup();
    expect(await cms.rebuild()).toMatchObject({ uploaded: 0, deleted: 0 });
    await site.delete("about/index.html");
    await site.put("stray.html", "x");
    expect(await cms.rebuild()).toMatchObject({ uploaded: 1, deleted: 1 });
    expect(await live("about/index.html")).toBeDefined();
  });

  it("does not reseed on later deployments", async () => {
    const { cms, live } = await setup();
    await cms.deletePage("seed-about");
    const { seedContent } = await import("../src/seed.ts");
    await cms.deploy(seedContent("Other", "journal"));
    expect(await live("about/index.html")).toBeUndefined();
    expect((await cms.getSettings()).title).toBe("Acme");
  });
});

describe("previews", () => {
  it("render unsaved content in any theme without touching the live site", async () => {
    const { cms, site, live } = await setup();
    const { url } = await cms.preview({ ...page, body: "Unsaved" }, undefined, "journal");
    const key = url.replace("https://example.com/", "");
    expect(await live(key)).toContain("Unsaved");
    const css = /href="\/(_preview\/[^"]+journal\.css)"/.exec((await live(key))!)![1]!;
    expect(await live(css)).toBeDefined();
    expect(await live("pricing/index.html")).toBeUndefined();
    const before = (await site.list("")).length;
    await cms.rebuild();
    expect((await site.list("")).length).toBe(before);
  });
});

describe("themes and settings", () => {
  it("switches themes, keeps the previous assets, and rejects stale settings", async () => {
    const { cms, site, live } = await setup();
    const s = await cms.getSettings();
    await cms.saveSettings({ ...s, theme: "journal" }, s.version);
    expect(await live("index.html")).toContain("journal.css");
    expect(new Set((await site.list("assets/")).map((e) => e.key.split("/")[1])).size).toBe(2);
    await expect(cms.saveSettings(s, s.version)).rejects.toMatchObject({ status: 409 });
  });

  it("copies a built-in theme, edits it live, and refuses a version that does not render", async () => {
    const { cms, live } = await setup();
    await expect(cms.saveTheme("starter", {}, 0, "a")).rejects.toMatchObject({ status: 400 });
    const t = await cms.copyTheme("midnight", "Acme brand", "a");
    expect(t).toMatchObject({ id: "acme-brand", version: 1 });
    await expect(cms.saveTheme(t.id, { ...t.files, "404.liquid": "{% if %}" }, 1, "a")).rejects.toMatchObject({ status: 422 });
    const s = await cms.getSettings();
    await cms.saveSettings({ ...s, theme: t.id }, s.version);
    expect(await live("index.html")).toContain("--bg: #10141f");

    await cms.saveTheme(t.id, { ...t.files, "404.liquid": "Lost?" }, 1, "a");
    expect(await live("404.html")).toContain("Lost?");
    const broken = cms.saveTheme(t.id, { ...t.files, "404.liquid": "{% if %}" }, 2, "a");
    await expect(broken).rejects.toMatchObject({ status: 422 });
    expect((await cms.getTheme(t.id)).version).toBe(2);
    await expect(cms.deleteTheme(t.id)).rejects.toMatchObject({ status: 409 });
  });

  it("can leave a theme that no longer works", async () => {
    const { cms, content, live } = await setup();
    const t = await cms.copyTheme("starter", "Mine", "a");
    const s = await cms.getSettings();
    await cms.saveSettings({ ...s, theme: t.id }, s.version);
    await content.delete("themes/mine.json");
    await expect(cms.rebuild()).rejects.toMatchObject({ status: 422 });
    await cms.saveSettings({ ...s, theme: "starter" }, s.version + 1);
    expect(await live("index.html")).toBeDefined();
  });
});
