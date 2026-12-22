/**
 * Runs the whole CMS on this machine without AWS: `npm run dev`.
 *
 *   http://localhost:4000  admin (signed in automatically as an admin)
 *   http://localhost:4001  the published site
 *
 * Data is kept in .data/; delete that directory to start over.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createApi } from "./api.ts";
import { Cms } from "./cms.ts";
import { type Media, mediaTarget } from "./media.ts";
import { HttpError } from "./model.ts";
import { seedContent } from "./seed.ts";
import { MemoryStore } from "./store.ts";
import { loadBuiltinThemes } from "./theme.ts";
import type { User, Users } from "./users.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const data = process.env.CMS_DATA_DIR ?? join(root, ".data");
const adminPort = Number(process.env.PORT ?? 4000);
const sitePort = adminPort + 1;
const siteUrl = `http://localhost:${sitePort}`;

const media: Media = {
  async list() {
    try {
      return readdirSync(join(data, "media"), { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => {
          const full = join(f.parentPath, f.name);
          const s = statSync(full);
          const key = full.slice(data.length + 1);
          return { key, url: `/${key}`, size: s.size, uploadedAt: s.mtime.toISOString() };
        })
        .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    } catch {
      return [];
    }
  },
  async startUpload(filename) {
    const { key } = mediaTarget(filename);
    return { post: { url: "/dev-upload", fields: { key } }, url: `/${key}` };
  },
  async delete(key) {
    rmSync(join(data, key), { force: true });
  },
};

const people: User[] = [{ id: "dev", email: "dev@localhost", role: "admin", status: "CONFIRMED" }];
const users: Users = {
  list: async () => people,
  async invite(email, role) {
    if (people.some((u) => u.email === email)) throw new HttpError(409, `${email} already has an account`);
    people.push({ id: `dev-${people.length}`, email, role, status: "FORCE_CHANGE_PASSWORD" });
  },
  async setRole(id, role) {
    const u = people.find((p) => p.id === id);
    if (u) u.role = role;
  },
  async remove(id) {
    people.splice(people.findIndex((p) => p.id === id), 1);
  },
};

const site = new MemoryStore();
const cms = new Cms({
  content: new MemoryStore(join(data, "content.json")),
  site,
  siteUrl,
  builtinThemes: loadBuiltinThemes(join(root, "themes")),
  invalidate: async () => {},
});
const api = createApi({ cms, media, users, siteUrl, invalidate: async () => {} });

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
};

function send(res: ServerResponse, status: number, body: string | Buffer, type: string) {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" }).end(body);
}
function sendFile(res: ServerResponse, base: string, path: string) {
  const full = normalize(join(base, path));
  try {
    if (!full.startsWith(normalize(`${base}/`))) throw new Error("outside base");
    send(res, 200, readFileSync(full), TYPES[extname(full)] ?? "application/octet-stream");
  } catch {
    send(res, 404, "not found", "text/plain");
  }
}
async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
}

async function admin(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url!, `http://localhost:${adminPort}`);
  // Only the admin page itself may talk to the unauthenticated dev API.
  if (req.headers.origin && req.headers.origin !== url.origin) return send(res, 403, "wrong origin", "text/plain");
  if (url.pathname === "/config.json") return send(res, 200, JSON.stringify({ dev: true }), "application/json");
  if (url.pathname === "/dev-upload" && req.method === "POST") {
    const form = await new Response(await readBody(req), { headers: { "content-type": req.headers["content-type"]! } }).formData();
    const target = join(data, normalize(String(form.get("key"))));
    if (!target.startsWith(join(data, "media/"))) return send(res, 400, "bad key", "text/plain");
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, Buffer.from(await (form.get("file") as File).arrayBuffer()));
    return res.writeHead(204).end();
  }
  if (url.pathname.startsWith("/api/")) {
    const r = await api({
      method: req.method!,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      body: (await readBody(req)).toString("utf8"),
      user: { id: "dev", email: "dev@localhost", role: process.env.CMS_DEV_ROLE === "editor" ? "editor" : "admin" },
    });
    return send(res, r.status, JSON.stringify(r.body), "application/json");
  }
  sendFile(res, join(root, "admin"), url.pathname === "/" ? "index.html" : url.pathname);
}

/** Mirrors infra/site-router.js and the CloudFront error page. */
async function serveSite(req: IncomingMessage, res: ServerResponse) {
  let { pathname } = new URL(req.url!, siteUrl);
  if (pathname.startsWith("/media/")) return sendFile(res, data, pathname);
  if (pathname.endsWith("/")) pathname += "index.html";
  else if (!pathname.split("/").pop()!.includes(".")) {
    return res.writeHead(301, { location: `/${pathname.replace(/^\/+/, "")}/` }).end();
  }
  const key = pathname.slice(1);
  const found = await site.get(key);
  const type = (k: string) => site.meta.get(k)?.contentType ?? "application/octet-stream";
  if (found) return send(res, 200, found.body, type(key));
  send(res, 404, (await site.get("404.html"))?.body ?? "not found", type("404.html"));
}

const listen = (port: number, fn: (req: IncomingMessage, res: ServerResponse) => unknown) =>
  createServer((req, res) => {
    Promise.resolve(fn(req, res)).catch((e) => {
      console.error(e);
      if (!res.headersSent) send(res, 500, "error", "text/plain");
    });
  }).listen(port, "127.0.0.1");

await cms.deploy(seedContent("My site", "starter"));
listen(adminPort, admin);
listen(sitePort, serveSite);
console.log(`admin  http://localhost:${adminPort}\nsite   ${siteUrl}`);
