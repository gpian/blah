/** HTTP API behind the admin UI. Transport-independent: Lambda and the dev server both call `handle`. */
import { z, ZodError } from "zod";
import type { Cms } from "./cms.ts";
import { isMediaKey, type Media } from "./media.ts";
import { HttpError, PageInput, SettingsInput, ThemeInput } from "./model.ts";
import { LockTimeout } from "./store.ts";
import { type Role, ROLES, type Users } from "./users.ts";

export interface ApiRequest {
  method: string;
  path: string;
  query: Record<string, string | undefined>;
  body: string | undefined;
  /** Verified identity; undefined role means signed in but not a member of any CMS group. */
  user: { id: string; email: string; role: Role | undefined };
}
export interface ApiResponse {
  status: number;
  body: unknown;
}

interface Ctx {
  id: string;
  json: unknown;
  query: ApiRequest["query"];
  user: ApiRequest["user"];
}
type Handler = (c: Ctx) => Promise<unknown>;

const versioned = z.object({ version: z.int() });
const role = z.enum(ROLES);

export function createApi(deps: { cms: Cms; media: Media; users: Users; siteUrl: string; invalidate(): Promise<void> }) {
  const { cms, media, users } = deps;
  const routes: [Role, string, RegExp, Handler][] = [];
  /** ":id" matches one path segment. Editors may use editor routes; admins may use all. */
  const route = (min: Role, spec: string, handler: Handler) => {
    const [method, path] = spec.split(" ") as [string, string];
    routes.push([min, method, new RegExp(`^/api${path.replace(":id", "(?<id>[A-Za-z0-9-]+)")}$`), handler]);
  };

  route("editor", "GET /me", async ({ user }) => ({ ...user, siteUrl: deps.siteUrl }));

  route("editor", "GET /pages", () => cms.listPages());
  route("editor", "POST /pages", ({ json, user }) => cms.createPage(PageInput.parse(json), user.email));
  route("editor", "GET /pages/:id", ({ id }) => cms.getPage(id));
  route("editor", "PUT /pages/:id", ({ id, json, user }) =>
    cms.savePage(id, PageInput.parse(json), versioned.parse(json).version, user.email));
  route("editor", "DELETE /pages/:id", ({ id }) => cms.deletePage(id));
  route("editor", "POST /pages/:id/publish", ({ id, user }) => cms.publishPage(id, user.email));
  route("editor", "POST /pages/:id/unpublish", ({ id }) => cms.unpublishPage(id));
  route("editor", "GET /pages/:id/revisions", ({ id }) => cms.listRevisions(id));
  route("editor", "GET /pages/:id/revision", ({ id, query }) => cms.getRevision(id, query.versionId ?? ""));
  route("editor", "POST /preview", ({ json }) => {
    const { id, themeId } = z.object({ id: z.string().optional(), themeId: z.string().optional() }).parse(json);
    return cms.preview(PageInput.parse(json), id, themeId);
  });

  route("editor", "GET /media", () => media.list());
  route("editor", "POST /media", ({ json }) => media.startUpload(z.object({ filename: z.string().max(300) }).parse(json).filename));
  route("editor", "DELETE /media", async ({ query }) => {
    const key = query.key ?? "";
    if (!isMediaKey(key)) throw new HttpError(400, "not a media key");
    const usedBy = query.force === "1" ? [] : await cms.usesOf(`/${key}`);
    if (usedBy.length) throw new HttpError(409, `still used by ${usedBy.join(", ")}`);
    await media.delete(key);
    await deps.invalidate();
  });

  // Editors read settings and themes to fill in the editor's template list.
  route("editor", "GET /settings", () => cms.getSettings());
  route("admin", "PUT /settings", ({ json }) => cms.saveSettings(SettingsInput.parse(json), versioned.parse(json).version));
  route("editor", "GET /themes", () => cms.listThemes());
  route("admin", "POST /themes", ({ json, user }) => {
    const { from, name } = z.object({ from: z.string(), name: z.string().trim().min(1).max(100) }).parse(json);
    return cms.copyTheme(from, name, user.email);
  });
  route("admin", "GET /themes/:id", ({ id }) => cms.getTheme(id));
  route("admin", "PUT /themes/:id", ({ id, json, user }) =>
    cms.saveTheme(id, ThemeInput.parse(json).files, versioned.parse(json).version, user.email));
  route("admin", "DELETE /themes/:id", ({ id }) => cms.deleteTheme(id));
  route("admin", "POST /rebuild", () => cms.rebuild());

  route("admin", "GET /users", () => users.list());
  route("admin", "POST /users", ({ json }) => {
    const u = z.object({ email: z.email().max(200).toLowerCase(), role }).parse(json);
    return users.invite(u.email, u.role);
  });
  const notSelf = (id: string, user: Ctx["user"]) => {
    if (id === user.id) throw new HttpError(400, "you cannot change or remove your own account");
  };
  route("admin", "PUT /users/:id", async ({ id, json, user }) => {
    notSelf(id, user);
    await users.setRole(id, z.object({ role }).parse(json).role);
  });
  route("admin", "DELETE /users/:id", async ({ id, user }) => {
    notSelf(id, user);
    await users.remove(id);
  });

  return async function handle(req: ApiRequest): Promise<ApiResponse> {
    try {
      if (!req.user.role) throw new HttpError(403, "your account has no role on this site");
      for (const [min, method, pattern, handler] of routes) {
        if (method !== req.method) continue;
        const m = pattern.exec(req.path);
        if (!m) continue;
        if (min === "admin" && req.user.role !== "admin") throw new HttpError(403, "only admins can do this");
        const result = await handler({ id: m.groups?.id ?? "", json: parseJson(req.body), query: req.query, user: req.user });
        return { status: 200, body: result ?? { ok: true } };
      }
      throw new HttpError(404, "no such API route");
    } catch (e) {
      return failure(e, req);
    }
  };
}

function parseJson(body: string | undefined): unknown {
  if (!body) return undefined;
  try {
    return JSON.parse(body);
  } catch {
    throw new HttpError(400, "the request body is not valid JSON");
  }
}

function failure(e: unknown, req: ApiRequest): ApiResponse {
  if (e instanceof HttpError) return { status: e.status, body: { error: e.message } };
  if (e instanceof LockTimeout) return { status: 503, body: { error: e.message } };
  if (e instanceof ZodError) {
    return { status: 400, body: { error: e.issues.map((i) => `${i.path.join(".") || "request"}: ${i.message}`).join("; ") } };
  }
  console.error(JSON.stringify({ level: "error", method: req.method, path: req.path, error: String(e), stack: (e as Error)?.stack }));
  return { status: 500, body: { error: "Something went wrong. Please try again." } };
}
