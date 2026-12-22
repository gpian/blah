import { fileURLToPath } from "node:url";
import { createApi } from "../src/api.ts";
import { Cms } from "../src/cms.ts";
import type { Media } from "../src/media.ts";
import { PageInput } from "../src/model.ts";
import { seedContent } from "../src/seed.ts";
import { MemoryStore } from "../src/store.ts";
import { loadBuiltinThemes } from "../src/theme.ts";
import type { Role, Users } from "../src/users.ts";

export const themes = loadBuiltinThemes(fileURLToPath(new URL("../themes", import.meta.url)));
export const input = (p: Partial<PageInput> & { title: string; path: string }) => PageInput.parse({ type: "page", ...p });

export async function setup(o: { seed?: boolean } = {}) {
  const content = new MemoryStore();
  const site = new MemoryStore();
  const calls = { invalidations: 0, deletedMedia: [] as string[], removedUsers: [] as string[] };
  const invalidate = async () => void calls.invalidations++;
  const siteUrl = "https://example.com";
  const cms = new Cms({ content, site, siteUrl, builtinThemes: themes, invalidate, lockWaitMs: 2000 });
  const seed = seedContent("Acme", "starter");
  await cms.deploy(o.seed === false ? { ...seed, pages: [] } : seed);

  const media: Media = {
    list: async () => [],
    startUpload: async (f) => ({ post: { url: "https://upload", fields: { f } }, url: "/media/x" }),
    delete: async (k) => void calls.deletedMedia.push(k),
  };
  const users: Users = {
    list: async () => [],
    invite: async () => {},
    setRole: async () => {},
    remove: async (id) => void calls.removedUsers.push(id),
  };
  const handle = createApi({ cms, media, users, siteUrl, invalidate });
  const call = async (role: Role | undefined, spec: string, body?: unknown) => {
    const [method, target] = spec.split(" ") as [string, string];
    const url = new URL(target, siteUrl);
    const r = await handle({
      method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      body: body === undefined ? undefined : JSON.stringify(body),
      user: { id: "me", email: "me@example.com", role },
    });
    return { status: r.status, body: r.body as any };
  };
  const live = async (key: string) => (await site.get(key))?.body;
  return { cms, content, site, calls, call, live };
}
