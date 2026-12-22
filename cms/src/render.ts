/** Renders the complete static site from published content. Pure: same input, same files. */
import { Marked } from "marked";
import { type Page, type Settings, slugify } from "./model.ts";
import { pageTemplates, type RenderTemplate, type Theme, themeAssets, themeRenderer, themeSettings } from "./theme.ts";

export interface SiteFile {
  body: string;
  contentType: string;
  cacheControl: string;
}
export type SiteFiles = Map<string, SiteFile>;

export interface SiteInput {
  settings: Settings;
  theme: Theme;
  /** Live pages and posts. */
  pages: Page[];
  /** Origin without a trailing slash. */
  siteUrl: string;
}

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  svg: "image/svg+xml",
  json: "application/json; charset=utf-8",
  xml: "application/xml; charset=utf-8",
  txt: "text/plain; charset=utf-8",
};
// Browsers always revalidate; CloudFront keeps a copy until the publish invalidates it.
const FRESH = "public, max-age=0, s-maxage=86400, must-revalidate";
const FOREVER = "public, max-age=31536000, immutable";

const file = (key: string, body: string, cacheControl = FRESH): [string, SiteFile] => [
  key,
  { body, contentType: TYPES[key.split(".").pop()!] ?? "application/octet-stream", cacheControl },
];

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const marked = new Marked({ gfm: true, async: false });
export const pageHtml = (p: Page) => (p.format === "markdown" ? (marked.parse(p.body) as string) : p.body);
export const pageUrl = (path: string) => (path === "" ? "/" : `/${path}/`);
/** Where a path is stored. A page at "404" becomes the site's error page. */
const pageKey = (path: string) => (path === "" ? "index.html" : path === "404" ? "404.html" : `${path}/index.html`);

function summary(p: Page, html: string) {
  if (p.excerpt) return p.excerpt;
  const text = html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " })[e]!)
    .replace(/\s+/g, " ")
    .trim();
  return text.length <= 180 ? text : `${text.slice(0, 180).replace(/\s+\S*$/, "")}…`;
}

interface View {
  title: string;
  url: string;
  path: string;
  type: string;
  template: string;
  content: string;
  excerpt: string;
  date: string;
  tags: string[];
  image: string;
}

function view(p: Page): View {
  const content = pageHtml(p);
  return {
    title: p.title,
    url: pageUrl(p.path),
    path: p.path,
    type: p.type,
    template: p.template,
    content,
    excerpt: summary(p, content),
    date: p.date,
    tags: p.tags,
    image: p.image,
  };
}

interface Meta {
  title: string;
  description: string;
  url?: string;
  image?: string;
  article?: boolean;
  noindex?: boolean;
  css?: string;
  js?: string;
}

/** Shared by the full build and by previews. */
class Renderer {
  private render: RenderTemplate;
  private base: Record<string, unknown>;
  readonly templates: string[];

  constructor(
    private input: Omit<SiteInput, "pages">,
    readonly posts: View[],
    assetBase: string,
    private hasFeed: boolean,
  ) {
    const { settings: s, theme } = input;
    this.templates = pageTemplates(theme);
    this.render = themeRenderer(theme, { asset: (name) => `${assetBase}${name}`, blogPath: s.blogPath });
    this.base = {
      site: {
        title: s.title,
        tagline: s.tagline,
        description: s.description,
        language: s.language,
        logo: s.logo,
        url: input.siteUrl,
        menus: s.menus,
        blog_url: pageUrl(s.blogPath),
        blog_title: s.blogTitle,
        has_feed: hasFeed,
      },
      settings: themeSettings(theme, s),
      posts,
    };
  }

  private absolute(url: string) {
    return url.startsWith("/") ? this.input.siteUrl + url : url;
  }

  /** The tags every theme needs in <head>; themes output them with {{ head | raw }}. */
  private head(m: Meta) {
    const s = this.input.settings;
    const tags = [
      `<title>${esc(m.title === s.title ? m.title : `${m.title} | ${s.title}`)}</title>`,
      m.description && `<meta name="description" content="${esc(m.description)}">`,
      (m.noindex || s.noindex) && `<meta name="robots" content="noindex">`,
      m.url && `<link rel="canonical" href="${esc(this.absolute(m.url))}">`,
      `<meta property="og:title" content="${esc(m.title)}">`,
      `<meta property="og:site_name" content="${esc(s.title)}">`,
      `<meta property="og:type" content="${m.article ? "article" : "website"}">`,
      m.description && `<meta property="og:description" content="${esc(m.description)}">`,
      m.url && `<meta property="og:url" content="${esc(this.absolute(m.url))}">`,
      m.image && `<meta property="og:image" content="${esc(this.absolute(m.image))}">`,
      `<meta name="twitter:card" content="${m.image ? "summary_large_image" : "summary"}">`,
      s.favicon && `<link rel="icon" href="${esc(s.favicon)}">`,
      this.hasFeed && `<link rel="alternate" type="application/rss+xml" title="${esc(s.title)}" href="/feed.xml">`,
      s.headHtml,
      m.css && `<style>${m.css.replace(/<\/style/gi, "<\\/style")}</style>`,
    ];
    return tags.filter(Boolean).join("\n");
  }

  private async layout(template: string, meta: Meta, context: object) {
    const ctx = { ...this.base, ...context };
    const content = await this.render(template, ctx);
    const foot = [
      this.input.settings.footerHtml,
      meta.js && `<script>${meta.js.replace(/<\/script/gi, "<\\/script")}</script>`,
    ];
    return this.render("layout", { ...ctx, content, head: this.head(meta), foot: foot.filter(Boolean).join("\n") });
  }

  page(p: Page) {
    const v = view(p);
    if (p.template === "none") return Promise.resolve(v.content);
    // A template from a previously active theme falls back to the default.
    const template = p.type === "post" ? "post" : this.templates.includes(p.template) ? `page.${p.template}` : "page";
    const isHome = p.path === "";
    return this.layout(
      template,
      {
        title: p.seoTitle || (isHome ? this.input.settings.title : p.title),
        description: p.seoDescription || (isHome && this.input.settings.description) || v.excerpt,
        url: p.path === "404" ? undefined : v.url,
        image: p.image,
        article: p.type === "post",
        noindex: p.noindex || p.path === "404",
        css: p.css,
        js: p.js,
      },
      { page: v },
    );
  }

  list(o: { title: string; url: string; posts: View[]; tag?: string; page?: number; pages?: number; prev?: string; next?: string }) {
    const { settings: s } = this.input;
    const suffix = o.page && o.page > 1 ? ` (${o.page})` : "";
    return this.layout(
      "list",
      { title: o.title + suffix, description: s.description, url: o.url },
      {
        list: {
          title: o.title,
          url: o.url,
          tag: o.tag ?? "",
          posts: o.posts,
          page: o.page ?? 1,
          pages: o.pages ?? 1,
          prev_url: o.prev ?? "",
          next_url: o.next ?? "",
        },
      },
    );
  }

  notFound() {
    return this.layout("404", { title: "Page not found", description: "", noindex: true }, {});
  }
}

const redirectHtml = (to: string) =>
  `<!doctype html><meta charset="utf-8"><title>Redirecting</title><link rel="canonical" href="${esc(to)}">` +
  `<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=${esc(to)}">` +
  `<p>This page has moved to <a href="${esc(to)}">${esc(to)}</a>.</p>\n`;

const postViews = (pages: Page[]) =>
  pages
    .filter((p) => p.type === "post")
    .sort((a, b) => b.date.localeCompare(a.date) || a.path.localeCompare(b.path))
    .map(view);

export async function renderSite(input: SiteInput): Promise<SiteFiles> {
  const { settings: s, theme, siteUrl } = input;
  // Listing order from storage is arbitrary; sort so that builds are reproducible.
  const pages = [...input.pages].sort((a, b) => a.path.localeCompare(b.path));
  const posts = postViews(pages);
  const assets = themeAssets(theme);
  const assetBase = `/assets/${assets.hash}/`;
  const r = new Renderer(input, posts, assetBase, posts.length > 0);
  const files: SiteFiles = new Map();
  const add = (key: string, body: string, cache?: string) => files.set(...file(key, body, cache));
  /** Generated files never replace a page an author made. */
  const addIfFree = (key: string, body: string) => files.has(key) || add(key, body);
  const indexable: { url: string; date?: string }[] = [];

  for (const p of pages) {
    add(pageKey(p.path), await r.page(p));
    if (!p.noindex && p.path !== "404") indexable.push({ url: pageUrl(p.path), date: p.updatedAt.slice(0, 10) });
  }

  // Blog index with pagination, and one page per tag.
  const blog = pageUrl(s.blogPath);
  if (posts.length) {
    const count = Math.ceil(posts.length / s.postsPerPage);
    const url = (n: number) => (n === 1 ? blog : `${blog}page/${n}/`);
    for (let n = 1; n <= count; n++) {
      const slice = posts.slice((n - 1) * s.postsPerPage, n * s.postsPerPage);
      const key = `${url(n).slice(1)}index.html`;
      if (files.has(key)) continue;
      add(
        key,
        await r.list({
          title: s.blogTitle,
          url: url(n),
          posts: slice,
          page: n,
          pages: count,
          prev: n > 1 ? url(n - 1) : undefined,
          next: n < count ? url(n + 1) : undefined,
        }),
      );
      if (n === 1) indexable.push({ url: blog });
    }
    const tags = new Map<string, { name: string; posts: View[] }>();
    for (const post of posts) {
      // Two spellings of a tag share a slug; a post carrying both is still listed once.
      for (const [slug, name] of new Map(post.tags.map((t) => [slugify(t), t]))) {
        if (!tags.has(slug)) tags.set(slug, { name, posts: [] });
        tags.get(slug)!.posts.push(post);
      }
    }
    for (const [slug, t] of tags) {
      const tagUrl = `${blog}tag/${slug}/`;
      addIfFree(`${tagUrl.slice(1)}index.html`, await r.list({ title: t.name, url: tagUrl, posts: t.posts, tag: t.name }));
    }
    add("feed.xml", feed(input, posts.slice(0, 20)));
  }
  // Without a home page the front page lists the posts.
  if (!files.has("index.html")) add("index.html", await r.list({ title: s.title, url: "/", posts: posts.slice(0, s.postsPerPage) }));
  if (!files.has("404.html")) add("404.html", await r.notFound());

  for (const { from, to } of s.redirects) addIfFree(pageKey(from), redirectHtml(to));

  add(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexable
      .map((u) => `<url><loc>${esc(siteUrl + u.url)}</loc>${u.date ? `<lastmod>${u.date}</lastmod>` : ""}</url>`)
      .join("\n")}\n</urlset>\n`,
  );
  add("robots.txt", s.noindex ? "User-agent: *\nDisallow: /\n" : `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`);
  for (const [name, body] of assets.files) add(`${assetBase.slice(1)}${name}`, body, FOREVER);
  return files;
}

function feed({ settings: s, siteUrl }: SiteInput, posts: View[]) {
  const items = posts.map(
    (p) =>
      `<item><title>${esc(p.title)}</title><link>${esc(siteUrl + p.url)}</link><guid>${esc(siteUrl + p.url)}</guid>` +
      `<pubDate>${new Date(`${p.date}T00:00:00Z`).toUTCString()}</pubDate><description>${esc(p.excerpt)}</description></item>`,
  );
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${esc(s.title)}</title>` +
    `<link>${esc(siteUrl)}/</link><description>${esc(s.description || s.tagline || s.title)}</description>` +
    `<language>${esc(s.language)}</language>\n${items.join("\n")}\n</channel></rss>\n`
  );
}

/** Renders one unsaved page with its own copy of the theme's assets, under `prefix`. */
export async function renderPreview(input: SiteInput, page: Page, prefix: string): Promise<SiteFiles> {
  const posts = postViews(input.pages.filter((p) => p.id !== page.id));
  const r = new Renderer(input, posts, `/${prefix}assets/`, posts.length > 0);
  const files: SiteFiles = new Map([file(`${prefix}index.html`, await r.page({ ...page, noindex: true }), "no-store")]);
  for (const [name, body] of themeAssets(input.theme).files) files.set(...file(`${prefix}assets/${name}`, body, "no-store"));
  return files;
}
