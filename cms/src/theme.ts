/** Loads themes and turns them into Liquid engines. Liquid is sandboxed: themes cannot run code on the server. */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Liquid, LiquidError } from "liquidjs";
import { HttpError, type Settings, slugify, ThemeManifest } from "./model.ts";

export type ThemeFiles = Record<string, string>;

/** Reads <dir>/<theme id>/** into memory. */
export function loadBuiltinThemes(dir: string): Map<string, ThemeFiles> {
  const themes = new Map<string, ThemeFiles>();
  for (const theme of readdirSync(dir, { withFileTypes: true })) {
    if (!theme.isDirectory()) continue;
    const files: ThemeFiles = {};
    for (const f of readdirSync(join(dir, theme.name), { withFileTypes: true, recursive: true })) {
      if (!f.isFile()) continue;
      const full = join(f.parentPath, f.name);
      files[full.slice(join(dir, theme.name).length + 1).replaceAll("\\", "/")] = readFileSync(full, "utf8");
    }
    themes.set(theme.name, files);
  }
  return themes;
}

export interface Theme {
  id: string;
  manifest: ThemeManifest;
  /** Files after applying `extends`. */
  files: ThemeFiles;
}

function parseManifest(id: string, files: ThemeFiles): ThemeManifest {
  let json: unknown;
  try {
    json = JSON.parse(files["theme.json"] ?? "");
  } catch (e) {
    throw new HttpError(422, `theme ${id}: theme.json is not valid JSON (${(e as Error).message})`);
  }
  const r = ThemeManifest.safeParse(json);
  if (!r.success) {
    const i = r.error.issues[0]!;
    throw new HttpError(422, `theme ${id}: theme.json ${i.path.join(".")}: ${i.message}`);
  }
  return r.data;
}

const REQUIRED = ["layout.liquid", "page.liquid", "post.liquid", "list.liquid", "404.liquid"];

export function resolveTheme(id: string, own: ThemeFiles, builtin: Map<string, ThemeFiles>): Theme {
  let manifest = parseManifest(id, own);
  let files = own;
  if (manifest.extends) {
    const parentFiles = builtin.get(manifest.extends);
    if (!parentFiles || manifest.extends === id) {
      throw new HttpError(422, `theme ${id}: extends must name another built-in theme`);
    }
    const parent = resolveTheme(manifest.extends, parentFiles, new Map([...builtin].filter(([k]) => k !== id)));
    files = { ...parent.files, ...own };
    const keys = new Set(manifest.settings.map((s) => s.key));
    manifest = {
      ...manifest,
      settings: [...parent.manifest.settings.filter((s) => !keys.has(s.key)), ...manifest.settings],
    };
  }
  const missing = REQUIRED.filter((f) => !(f in files));
  if (missing.length) throw new HttpError(422, `theme ${id}: missing ${missing.join(", ")}`);
  return { id, manifest, files };
}

/** Page templates an author can choose from: page.<name>.liquid. */
export const pageTemplates = (theme: Theme) =>
  Object.keys(theme.files).flatMap((f) => /^page\.([a-z0-9-]+)\.liquid$/.exec(f)?.[1] ?? []);

/** Theme settings with defaults filled in. Stored values that no longer fit the schema fall back to the default. */
export function themeSettings(theme: Theme, settings: Settings): Record<string, unknown> {
  const saved = settings.themeSettings[theme.id] ?? {};
  return Object.fromEntries(
    theme.manifest.settings.map((s) => {
      const v = saved[s.key];
      const ok =
        s.type === "color"
          ? typeof v === "string" && /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)
          : s.type === "select"
            ? (s.options ?? []).some((o) => o.value === v)
            : s.type === "text"
              ? typeof v === "string"
              : typeof v === s.type;
      return [s.key, ok ? v : s.default];
    }),
  );
}

export interface ThemeAssets {
  /** Changes whenever any asset changes, so assets can be cached forever. */
  hash: string;
  files: Map<string, string>;
}

export function themeAssets(theme: Theme): ThemeAssets {
  const files = new Map(
    Object.entries(theme.files)
      .filter(([f]) => f.startsWith("assets/"))
      .map(([f, body]) => [f.slice("assets/".length), body] as const)
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );
  const hash = createHash("sha256").update(JSON.stringify([...files])).digest("hex").slice(0, 12);
  return { hash, files };
}

export type RenderTemplate = (name: string, context: object) => Promise<string>;

/** @param urls how the theme's `asset_url` and `tag_url` filters build links */
export function themeRenderer(theme: Theme, urls: { asset(name: string): string; blogPath: string }): RenderTemplate {
  const templates = Object.fromEntries(Object.entries(theme.files).filter(([f]) => f.endsWith(".liquid")));
  const engine = new Liquid({
    templates, // in memory only: no file system access
    extname: ".liquid",
    cache: true,
    outputEscape: "escape",
    ownPropertyOnly: true,
    timezoneOffset: 0,
    // Stops a runaway template from holding the publish lock.
    parseLimit: 2_000_000,
    renderLimit: 5_000,
    memoryLimit: 50_000_000,
  });
  engine.registerFilter("asset_url", (name: unknown) => urls.asset(String(name)));
  engine.registerFilter("tag_url", (tag: unknown) => `/${urls.blogPath}/tag/${slugify(String(tag))}/`);
  return async (name, context) => {
    try {
      return (await engine.renderFile(name, context)) as string;
    } catch (e) {
      if (LiquidError.is(e) || /ENOENT|limit exceeded/.test(String(e))) {
        throw new HttpError(422, `theme ${theme.id}: ${(e as Error).message}`);
      }
      throw e;
    }
  };
}
