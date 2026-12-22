import { describe, expect, it } from "vitest";
import { type Page, PageInput, SettingsInput } from "../src/model.ts";
import { renderSite } from "../src/render.ts";
import { resolveTheme } from "../src/theme.ts";
import { themes } from "./helpers.ts";

const at = "2026-01-02T00:00:00Z";
const doc = (p: Partial<PageInput> & { title: string; path: string }): Page => ({
  ...PageInput.parse({ type: "page", date: "2026-01-02", ...p }),
  id: p.path, version: 1, createdAt: at, updatedAt: at, updatedBy: "a",
});
async function build(pages: Page[], settings: Partial<SettingsInput> = {}, theme = "starter") {
  const s = { ...SettingsInput.parse({ title: "Acme & Co", theme, ...settings }), version: 1 };
  const t = resolveTheme(theme, themes.get(theme)!, themes);
  const files = await renderSite({ settings: s, theme: t, pages, siteUrl: "https://example.com" });
  return { files, html: (k: string) => files.get(k)?.body ?? "" };
}
const posts = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    doc({ type: "post", title: `Post ${i + 1}`, path: `blog/p${i + 1}`, date: `2026-02-${String(i + 1).padStart(2, "0")}`, tags: ["Big News"] }));

describe("renderSite", () => {
  it.each([...themes.keys()])("theme %s renders every page type", async (theme) => {
    const { files, html } = await build(
      [doc({ title: "Home", path: "", template: "landing" }), doc({ title: "Wide", path: "wide", template: "wide" }), ...posts(3)],
      { postsPerPage: 2 }, theme,
    );
    for (const k of ["index.html", "wide/index.html", "blog/index.html", "blog/page/2/index.html", "blog/tag/big-news/index.html",
      "blog/p1/index.html", "feed.xml", "sitemap.xml", "robots.txt", "404.html"]) expect(files.has(k), k).toBe(true);
    expect(html("blog/p1/index.html")).toContain("February 1, 2026");
    for (const [k, f] of files) if (k.endsWith(".html")) expect(f.body, k).not.toMatch(/\{\{|\{%|\[object/);
    // Every asset a page links to exists.
    for (const [, href] of html("index.html").matchAll(/(?:href|src)="\/(assets\/[^"]+)"/g)) expect(files.has(href!)).toBe(true);
  });

  it("escapes titles but not page content", async () => {
    const { html } = await build([doc({ title: "<b>x</b>", path: "x", format: "html", body: "<em>ok</em>" })]);
    expect(html("x/index.html")).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html("x/index.html")).not.toContain("<b>x</b>");
    expect(html("x/index.html")).toContain("<em>ok</em>");
  });

  it("serves page CSS and JavaScript, and whole documents with template none", async () => {
    const { html } = await build([
      doc({ title: "A", path: "a", css: "h1{color:red}", js: "console.log('</script>')" }),
      doc({ title: "B", path: "b", format: "html", template: "none", body: "<!doctype html><p>mine</p>" }),
    ]);
    expect(html("a/index.html")).toContain("<style>h1{color:red}</style>");
    expect(html("a/index.html")).toContain("<script>console.log('<\\/script>')</script>");
    expect(html("b/index.html")).toBe("<!doctype html><p>mine</p>");
  });

  it("writes SEO tags and leaves noindex pages out of the sitemap", async () => {
    const { html } = await build([
      doc({ title: "A", path: "a", seoTitle: "Better", seoDescription: "Desc", image: "/media/2026/01/x.png" }),
      doc({ title: "Hidden", path: "hidden", noindex: true }),
    ]);
    const a = html("a/index.html");
    expect(a).toContain("<title>Better | Acme &amp; Co</title>");
    expect(a).toContain('<link rel="canonical" href="https://example.com/a/">');
    expect(a).toContain('<meta property="og:image" content="https://example.com/media/2026/01/x.png">');
    expect(html("sitemap.xml")).toContain("/a/");
    expect(html("sitemap.xml")).not.toContain("hidden");
  });

  it("lets authored pages win over generated ones and redirects", async () => {
    const { html } = await build(
      [doc({ title: "My blog page", path: "blog", body: "custom" }), doc({ title: "Lost", path: "404", body: "gone fishing" }), ...posts(1)],
      { redirects: [{ from: "blog", to: "/x/" }, { from: "old", to: "https://other.example/?a=1&b=2" }] },
    );
    expect(html("blog/index.html")).toContain("custom");
    expect(html("404.html")).toContain("gone fishing");
    expect(html("old/index.html")).toContain("url=https://other.example/?a=1&amp;b=2");
  });

  it("ignores stored theme settings that do not fit", async () => {
    const { html } = await build([], { themeSettings: { starter: { accent: "red;}</style><script>", text: "#123456" } } });
    expect(html("index.html")).toContain("--accent: #1f5eff");
    expect(html("index.html")).toContain("--text: #123456");
  });
});

describe("paths", () => {
  it.each(["A", "a//b", "../x", "media/x", "assets", "a_b", "a b", "a.html"])("rejects %s", (path) => {
    expect(PageInput.safeParse({ type: "page", title: "t", path }).success).toBe(false);
  });
  it("strips surrounding slashes", () => {
    expect(PageInput.parse({ type: "page", title: "t", path: "/about/team/" }).path).toBe("about/team");
  });
});
