/** Document shapes and input validation. */
import { z } from "zod";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const SEGMENT = "[a-z0-9]+(?:-[a-z0-9]+)*";
const PATH = new RegExp(`^(?:${SEGMENT}(?:/${SEGMENT})*)?$`);
/** First path segments the CMS serves itself. */
const RESERVED = new Set(["media", "assets"]);

/** A site path without surrounding slashes. "" is the home page. */
const path = z
  .string()
  .max(200)
  .transform((p) => p.trim().replace(/^\/+|\/+$/g, ""))
  .refine((p) => PATH.test(p), "use lowercase letters, digits, hyphens and / only")
  .refine((p) => !RESERVED.has(p.split("/")[0]!), "this path is reserved");

/** Links authors put in structured fields: site-relative, web, mail and phone only. */
const link = z
  .string()
  .max(2000)
  .refine((u) => /^(https?:\/\/|mailto:|tel:|#|\/(?!\/))/i.test(u), "must start with /, #, https://, mailto: or tel:");
const optionalLink = z.union([z.literal(""), link]);

export const slugify = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const PageInput = z.object({
  type: z.enum(["page", "post"]),
  title: z.string().trim().min(1).max(200),
  path,
  format: z.enum(["markdown", "html"]).default("markdown"),
  body: z.string().max(1_000_000).default(""),
  /** Theme template variant, "" for the default, or "none" to serve the body as the whole document. */
  template: z
    .string()
    .regex(/^[a-z0-9-]*$/)
    .max(50)
    .default(""),
  excerpt: z.string().max(1000).default(""),
  date: z.iso.date().default(() => new Date().toISOString().slice(0, 10)),
  tags: z.array(z.string().trim().min(1).max(50).refine((t) => slugify(t) !== "", "needs a letter or digit")).max(30).default([]),
  image: optionalLink.default(""),
  seoTitle: z.string().max(200).default(""),
  seoDescription: z.string().max(500).default(""),
  noindex: z.boolean().default(false),
  css: z.string().max(200_000).default(""),
  js: z.string().max(200_000).default(""),
});
export type PageInput = z.infer<typeof PageInput>;

/** pages/<id>.json: the working copy. */
export interface Page extends PageInput {
  id: string;
  /** Increases by one with every save; the base for optimistic locking. */
  version: number;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}
/** published/<id>.json: the snapshot that is live. */
export interface PublishedPage extends Page {
  publishedAt: string;
  publishedBy: string;
}

const menu = z.array(z.object({ label: z.string().trim().min(1).max(100), url: link })).max(50);

export const SettingsInput = z.object({
  title: z.string().trim().min(1).max(200),
  tagline: z.string().max(300).default(""),
  description: z.string().max(500).default(""),
  language: z
    .string()
    .regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/)
    .default("en"),
  logo: optionalLink.default(""),
  favicon: optionalLink.default(""),
  theme: z.string().max(60),
  /** Values per theme id, so switching themes back and forth keeps them. */
  themeSettings: z.record(z.string(), z.record(z.string(), z.union([z.string().max(2000), z.number(), z.boolean()]))).default({}),
  menus: z.object({ main: menu.default([]), footer: menu.default([]) }).default({ main: [], footer: [] }),
  blogPath: path.refine((p) => p !== "", "required").default("blog"),
  blogTitle: z.string().trim().min(1).max(200).default("Blog"),
  postsPerPage: z.int().min(1).max(100).default(10),
  redirects: z.array(z.object({ from: path.refine((p) => p !== "", "required"), to: link })).max(2000).default([]),
  headHtml: z.string().max(50_000).default(""),
  footerHtml: z.string().max(50_000).default(""),
  noindex: z.boolean().default(false),
});
export type SettingsInput = z.infer<typeof SettingsInput>;

/** settings.json */
export interface Settings extends SettingsInput {
  version: number;
}

const THEME_FILE = /^(theme\.json|[a-z0-9-]+(\.[a-z0-9-]+)?\.liquid|partials\/[a-z0-9-]+\.liquid|assets\/[a-z0-9._-]+\.(css|js|svg|json|txt))$/;

export const ThemeInput = z.object({
  files: z
    .record(z.string().regex(THEME_FILE, "not a valid theme file name"), z.string())
    .refine((f) => "theme.json" in f, "theme.json is required")
    .refine((f) => Object.values(f).reduce((n, s) => n + s.length, 0) <= 1_000_000, "theme is larger than 1 MB"),
});

export const ThemeManifest = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().max(500).default(""),
  /** A built-in theme that supplies every file and setting this theme does not define. */
  extends: z.string().optional(),
  settings: z
    .array(
      z.object({
        key: z.string().regex(/^[a-z][a-z0-9_]*$/),
        label: z.string(),
        type: z.enum(["color", "text", "number", "boolean", "select"]),
        default: z.union([z.string(), z.number(), z.boolean()]),
        options: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
      }),
    )
    .default([]),
});
export type ThemeManifest = z.infer<typeof ThemeManifest>;

/** themes/<id>.json: a tenant's own theme. Built-in themes ship with the code. */
export interface ThemeDoc {
  id: string;
  files: Record<string, string>;
  version: number;
  updatedAt: string;
  updatedBy: string;
}
