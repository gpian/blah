/**
 * The CMS itself: pages, publishing, settings and themes on top of two stores.
 *
 * content store (source of truth)          site store (derived, can be rebuilt any time)
 *   pages/<id>.json      working copies       the complete static site
 *   published/<id>.json  live snapshots       _preview/<uuid>/ short-lived previews
 *   paths/<path>.json    path ownership
 *   settings.json, themes/<id>.json
 *   locks/publish.json
 */
import { randomUUID } from "node:crypto";
import {
  HttpError,
  type Page,
  type PageInput,
  type PublishedPage,
  type Settings,
  type SettingsInput,
  slugify,
  type ThemeDoc,
} from "./model.ts";
import { renderPreview, renderSite, type SiteFiles } from "./render.ts";
import { Docs, etagOf, mapLimit, PreconditionFailed, type Store, withLock } from "./store.ts";
import { pageTemplates, resolveTheme, type Theme, type ThemeFiles } from "./theme.ts";

export const PREVIEW_PREFIX = "_preview/";
const ASSET_GENERATIONS = 5;
/** A path claimed this recently may belong to a page that is still being written. */
const CLAIM_GRACE_MS = 60_000;

export type PageStatus = "draft" | "published" | "changed";

export interface CmsOptions {
  content: Store;
  site: Store;
  siteUrl: string;
  builtinThemes: Map<string, ThemeFiles>;
  /** Clears the CDN after the site changed. */
  invalidate(): Promise<void>;
  /** Longer than the process can live. */
  lockLeaseMs?: number;
  lockWaitMs?: number;
}

interface Live {
  settings: Settings;
  pages: Map<string, PublishedPage>;
  /** Set to render with this theme instead of loading settings.theme. */
  theme?: Theme;
}

export class Cms {
  private pages: Docs<Page>;
  private published: Docs<PublishedPage>;
  private themes: Docs<ThemeDoc>;
  private root: Docs<Settings>;
  private claims: Docs<{ pageId: string; at: string }>;

  constructor(private o: CmsOptions) {
    this.pages = new Docs(o.content, "pages/");
    this.published = new Docs(o.content, "published/");
    this.themes = new Docs(o.content, "themes/");
    this.root = new Docs(o.content, "");
    this.claims = new Docs(o.content, "paths/");
  }

  // ---- pages ---------------------------------------------------------------

  async listPages() {
    const [pages, live] = await Promise.all([this.pages.list(), this.published.list()]);
    const liveVersion = new Map(live.map((p) => [p.id, p.version]));
    return pages
      .map(({ id, type, title, path, date, tags, updatedAt, updatedBy, version }) => ({
        id, type, title, path, date, tags, updatedAt, updatedBy,
        status: status(version, liveVersion.get(id)),
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getPage(id: string) {
    const [page, live] = await Promise.all([this.requirePage(id), this.published.get(id)]);
    return { ...page.value, status: status(page.value.version, live?.value.version), livePath: live?.value.path };
  }

  async createPage(input: PageInput, user: string) {
    const now = new Date().toISOString();
    const page: Page = { ...input, id: randomUUID(), version: 1, createdAt: now, updatedAt: now, updatedBy: user };
    await this.claimPath(page.path, page.id);
    await this.pages.put(page.id, page, { ifAbsent: true });
    return this.getPage(page.id);
  }

  /** @param baseVersion the version the editor started from */
  async savePage(id: string, input: PageInput, baseVersion: number, user: string) {
    const { value: current, etag } = await this.requirePage(id);
    if (current.version !== baseVersion) throw staleEdit(current.updatedBy);
    if (input.type !== current.type) throw new HttpError(400, "the type of a page cannot be changed");
    const page: Page = {
      ...input,
      id,
      version: current.version + 1,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
      updatedBy: user,
    };
    const moved = page.path !== current.path;
    if (moved) await this.claimPath(page.path, id);
    try {
      await this.pages.put(id, page, { ifMatch: etag });
    } catch (e) {
      if (!(e instanceof PreconditionFailed)) throw e;
      // An unused claim on the new path is taken over by whoever wants it next.
      throw staleEdit("someone else");
    }
    if (moved) await this.releasePath(current.path, id);
    return this.getPage(id);
  }

  async deletePage(id: string) {
    const { value: page } = await this.requirePage(id);
    if (await this.published.get(id)) await this.unpublishPage(id);
    await this.pages.delete(id);
    await this.releasePath(page.path, id);
  }

  async publishPage(id: string, user: string) {
    await this.commit(async (live) => {
      const { value: page } = await this.requirePage(id);
      const before = live.pages.get(id);
      for (const other of live.pages.values()) {
        if (other.id !== id && other.path === page.path) {
          throw new HttpError(409, `"${other.title}" is still live at /${page.path}. Publish or unpublish it first.`);
        }
      }
      const next: PublishedPage = { ...page, publishedAt: new Date().toISOString(), publishedBy: user };
      live.pages.set(id, next);

      // Keep old links working when a live page moves, and never shadow or loop back to a live page.
      let redirects = live.settings.redirects.filter((r) => r.from !== page.path);
      if (before && before.path !== page.path && before.path !== "" && before.path !== "404") {
        redirects = [
          ...redirects.filter((r) => r.from !== before.path),
          { from: before.path, to: page.path === "" ? "/" : `/${page.path}/` },
        ];
      }
      const settingsChanged = JSON.stringify(redirects) !== JSON.stringify(live.settings.redirects);
      const base = live.settings;
      if (settingsChanged) live.settings = { ...base, redirects, version: base.version + 1 };
      return async () => {
        if (settingsChanged) await this.writeSettings(live.settings, base.version);
        await this.published.put(id, next);
      };
    });
    return this.getPage(id);
  }

  async unpublishPage(id: string) {
    await this.commit(async (live) => {
      live.pages.delete(id);
      return () => this.published.delete(id);
    });
    return this.getPage(id);
  }

  /** Every save is an S3 object version, so history needs no extra storage. */
  async listRevisions(id: string) {
    const key = this.pages.key(id);
    const versions = await this.o.content.versions(key, 30);
    const docs = await mapLimit(versions, 10, async ({ versionId }) => {
      const body = await this.o.content.getVersion(key, versionId);
      if (!body) return undefined;
      const { version, title, updatedAt, updatedBy } = JSON.parse(body) as Page;
      return { versionId, version, title, updatedAt, updatedBy };
    });
    return docs.filter((d) => d !== undefined);
  }

  async getRevision(id: string, versionId: string): Promise<Page> {
    const body = await this.o.content.getVersion(this.pages.key(id), versionId);
    if (!body) throw new HttpError(404, "revision not found");
    return JSON.parse(body) as Page;
  }

  /** Writes a throwaway rendering of unsaved content to the site and returns its URL. */
  async preview(input: PageInput, id: string | undefined, themeId?: string) {
    const live = await this.loadLive();
    const theme = await this.loadTheme(themeId ?? live.settings.theme);
    const now = new Date().toISOString();
    const page: Page = { ...input, id: id ?? "preview", version: 0, createdAt: now, updatedAt: now, updatedBy: "" };
    const prefix = `${PREVIEW_PREFIX}${randomUUID()}/`;
    const files = await renderPreview({ ...live, theme, pages: [...live.pages.values()], siteUrl: this.o.siteUrl }, page, prefix);
    await this.upload([...files]);
    return { url: `${this.o.siteUrl}/${prefix}index.html` };
  }

  private async requirePage(id: string) {
    const page = await this.pages.get(id);
    if (!page) throw new HttpError(404, "page not found");
    return page;
  }

  /**
   * Makes paths unique without a database: paths/<path>.json can be created only once.
   * A claim whose page is gone or has moved away is stale and may be taken over.
   */
  private async claimPath(path: string, pageId: string) {
    const id = claimId(path);
    const claim = { pageId, at: new Date().toISOString() };
    const taken = new HttpError(409, `another page already uses /${path}`);
    try {
      await this.claims.put(id, claim, { ifAbsent: true });
    } catch (e) {
      if (!(e instanceof PreconditionFailed)) throw e;
      const held = await this.claims.get(id);
      if (held?.value.pageId === pageId) return;
      if (held) {
        const holder = await this.pages.get(held.value.pageId);
        if (holder?.value.path === path) throw taken;
        if (Date.now() - Date.parse(held.value.at) < CLAIM_GRACE_MS) throw taken;
      }
      try {
        await this.claims.put(id, claim, held ? { ifMatch: held.etag } : { ifAbsent: true });
      } catch (err) {
        throw err instanceof PreconditionFailed ? taken : err;
      }
    }
  }

  private async releasePath(path: string, pageId: string) {
    const held = await this.claims.get(claimId(path));
    if (held?.value.pageId === pageId) await this.claims.delete(claimId(path));
  }

  // ---- settings --------------------------------------------------------------

  async getSettings(): Promise<Settings> {
    const s = await this.root.get("settings");
    if (!s) throw new HttpError(503, "the site has not been set up yet");
    return s.value;
  }

  /** Settings are not drafted: saving them rebuilds the live site. */
  async saveSettings(input: SettingsInput, baseVersion: number) {
    await this.commit(async (live) => {
      if (live.settings.version !== baseVersion) throw staleEdit("someone else, or by moving a published page");
      const next = { ...input, version: baseVersion + 1 };
      live.settings = next;
      return () => this.writeSettings(next, baseVersion);
    });
    return this.getSettings();
  }

  private async writeSettings(next: Settings, baseVersion: number) {
    const current = await this.root.get("settings");
    if (current?.value.version !== baseVersion) throw staleEdit("someone else");
    await this.root.put("settings", next, { ifMatch: current.etag });
  }

  // ---- themes ----------------------------------------------------------------

  async listThemes() {
    const custom = await this.themes.list();
    const describe = (id: string, files: ThemeFiles, builtin: boolean) => {
      try {
        const t = resolveTheme(id, files, this.o.builtinThemes);
        return { id, builtin, ...t.manifest, templates: pageTemplates(t) };
      } catch (e) {
        return { id, builtin, name: id, description: "", settings: [], templates: [], error: (e as Error).message };
      }
    };
    return [
      ...[...this.o.builtinThemes].map(([id, files]) => describe(id, files, true)),
      ...custom.map((t) => describe(t.id, t.files, false)),
    ];
  }

  async getTheme(id: string) {
    const builtin = this.o.builtinThemes.get(id);
    if (builtin) return { id, builtin: true, files: builtin, version: 0 };
    const doc = await this.themes.get(id);
    if (!doc) throw new HttpError(404, "theme not found");
    return { ...doc.value, builtin: false };
  }

  /** Copies a theme into an editable one. Copies of built-ins are complete, so later releases do not change them. */
  async copyTheme(from: string, name: string, user: string) {
    const id = slugify(name).slice(0, 50);
    if (!id) throw new HttpError(400, "the theme name needs a letter or digit");
    if (this.o.builtinThemes.has(id)) throw new HttpError(409, `a theme named ${id} already exists`);
    const theme = await this.loadTheme(from);
    const { extends: _, ...manifest } = theme.manifest;
    const files = { ...theme.files, "theme.json": `${JSON.stringify({ ...manifest, name }, null, 2)}\n` };
    const doc: ThemeDoc = { id, files, version: 1, updatedAt: new Date().toISOString(), updatedBy: user };
    try {
      await this.themes.put(id, doc, { ifAbsent: true });
    } catch (e) {
      throw e instanceof PreconditionFailed ? new HttpError(409, `a theme named ${id} already exists`) : e;
    }
    return this.getTheme(id);
  }

  /** Saving the active theme rebuilds the site. A theme that does not render is rejected, active or not. */
  async saveTheme(id: string, files: ThemeFiles, baseVersion: number, user: string) {
    if (this.o.builtinThemes.has(id)) throw new HttpError(400, "built-in themes are read-only; make a copy first");
    const current = await this.themes.get(id);
    if (!current) throw new HttpError(404, "theme not found");
    if (current.value.version !== baseVersion) throw staleEdit(current.value.updatedBy);
    const theme = resolveTheme(id, files, this.o.builtinThemes);
    const doc: ThemeDoc = { id, files, version: baseVersion + 1, updatedAt: new Date().toISOString(), updatedBy: user };
    const write = async () => {
      try {
        await this.themes.put(id, doc, { ifMatch: current.etag });
      } catch (e) {
        throw e instanceof PreconditionFailed ? staleEdit("someone else") : e;
      }
    };
    await this.commit(async (live) => {
      if (live.settings.theme === id) live.theme = theme;
      else await renderSite({ ...live, theme, pages: [...live.pages.values()], siteUrl: this.o.siteUrl });
      return write;
    });
    return this.getTheme(id);
  }

  async deleteTheme(id: string) {
    if (this.o.builtinThemes.has(id)) throw new HttpError(400, "built-in themes cannot be deleted");
    await this.commit(async (live) => {
      if (live.settings.theme === id) throw new HttpError(409, "this theme is in use");
      return () => this.themes.delete(id);
    });
  }

  private async loadTheme(id: string): Promise<Theme> {
    const files = this.o.builtinThemes.get(id) ?? (await this.themes.get(id))?.value.files;
    if (!files) throw new HttpError(422, `theme ${id} does not exist`);
    return resolveTheme(id, files, this.o.builtinThemes);
  }

  // ---- publishing --------------------------------------------------------------

  /** Names of everything that mentions a media URL, drafts included. */
  async usesOf(url: string): Promise<string[]> {
    const [pages, live, themes, settings] = await Promise.all([
      this.pages.list(), this.published.list(), this.themes.list(), this.getSettings(),
    ]);
    const mentions = (doc: unknown) => JSON.stringify(doc).includes(url);
    const { redirects: _, ...rest } = settings;
    return [
      ...new Set([...pages, ...live].filter(mentions).map((p) => `"${p.title}"`)),
      ...themes.filter(mentions).map((t) => `theme ${t.id}`),
      ...(mentions(rest) ? ["site settings"] : []),
    ];
  }

  rebuild() {
    return this.commit(async () => async () => {});
  }

  /** Creates the initial content on first deployment, then (re)builds the site. */
  async deploy(seed: { settings: SettingsInput; pages: PageInput[] }) {
    if (!(await this.root.get("settings"))) {
      const now = new Date().toISOString();
      for (const input of seed.pages) {
        // Fixed ids keep a retried deployment from seeding twice.
        const id = `seed-${input.path.replaceAll("/", "-") || "home"}`;
        const page: Page = { ...input, id, version: 1, createdAt: now, updatedAt: now, updatedBy: "setup" };
        await this.claims.put(claimId(page.path), { pageId: id, at: now });
        await this.pages.put(id, page);
        await this.published.put(id, { ...page, publishedAt: now, publishedBy: "setup" });
      }
      await this.root.put("settings", { ...seed.settings, version: 1 });
    }
    return this.rebuild();
  }

  private async loadLive(): Promise<Live> {
    const [settings, published] = await Promise.all([this.getSettings(), this.published.list()]);
    return { settings, pages: new Map(published.map((p) => [p.id, p])) };
  }

  /**
   * The only way the live site changes. Under the publish lock: load what is live, let
   * `change` modify it, render everything, and only then save the change and sync the
   * files. A change that does not render is rejected before anything is written, and a
   * sync that dies half way is repaired by the next publish.
   */
  private async commit(change: (live: Live) => Promise<() => Promise<unknown>>) {
    const lock = { leaseMs: this.o.lockLeaseMs ?? 60_000, waitMs: this.o.lockWaitMs ?? 10_000 };
    return withLock(this.o.content, "locks/publish.json", lock, async () => {
      const live = await this.loadLive();
      const persist = await change(live);
      // Loaded after the change, so a site with a broken theme can still switch to another one.
      const theme = live.theme ?? (await this.loadTheme(live.settings.theme));
      const files = await renderSite({ ...live, theme, pages: [...live.pages.values()], siteUrl: this.o.siteUrl });
      await persist();
      return this.sync(files);
    });
  }

  /** Makes the site bucket match `files`, touching only objects that differ. */
  private async sync(files: SiteFiles) {
    const existing = (await this.o.site.list("")).filter((e) => !e.key.startsWith(PREVIEW_PREFIX));
    const etags = new Map(existing.map((e) => [e.key, e.etag]));
    const changed = [...files].filter(([key, f]) => etags.get(key) !== etagOf(f.body));

    // Visitors may still hold pages that use the previous theme's assets, so keep a few generations.
    const generation = (key: string) => /^assets\/([^/]+)\//.exec(key)?.[1];
    const newest = new Map<string, string>();
    for (const e of existing) {
      const g = generation(e.key);
      if (g && e.lastModified > (newest.get(g) ?? "")) newest.set(g, e.lastModified);
    }
    const kept = new Set(
      [...newest].sort(([, a], [, b]) => b.localeCompare(a)).slice(0, ASSET_GENERATIONS).map(([g]) => g),
    );
    const stale = existing.filter((e) => !files.has(e.key) && !kept.has(generation(e.key) ?? ""));

    // Assets first, so that no page is ever live before the files it needs.
    await this.upload(changed.filter(([key]) => generation(key)));
    await this.upload(changed.filter(([key]) => !generation(key)));
    await mapLimit(stale, 20, (e) => this.o.site.delete(e.key));
    // Always: an earlier publish may have synced files and died before clearing the CDN.
    await this.o.invalidate();
    return { files: files.size, uploaded: changed.length, deleted: stale.length };
  }

  private upload(files: SiteFiles extends Map<infer K, infer V> ? [K, V][] : never) {
    return mapLimit(files, 20, ([key, f]) =>
      this.o.site.put(key, f.body, { contentType: f.contentType, cacheControl: f.cacheControl }),
    );
  }
}

const claimId = (path: string) => path || "_home";
const status = (version: number, live: number | undefined): PageStatus =>
  live === undefined ? "draft" : live === version ? "published" : "changed";
const staleEdit = (by: string) =>
  new HttpError(409, `This was changed by ${by} since you opened it. Reload to get the latest version.`);
