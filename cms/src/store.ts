/**
 * The "database": a small key/value interface over S3.
 *
 * What the CMS relies on, all native S3 features:
 *  - strong read-after-write consistency
 *  - conditional writes (If-Match / If-None-Match) for optimistic locking and uniqueness
 *  - bucket versioning for revision history
 */
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export interface Entry {
  key: string;
  etag: string;
  size: number;
  lastModified: string;
}
export interface Version {
  versionId: string;
  lastModified: string;
}
export interface PutOptions {
  /** Write only if the object still has this ETag. */
  ifMatch?: string;
  /** Write only if the object does not exist. */
  ifAbsent?: boolean;
  contentType?: string;
  cacheControl?: string;
}

export interface Store {
  get(key: string): Promise<{ body: string; etag: string } | undefined>;
  /** Returns the new ETag. Throws PreconditionFailed when a condition does not hold. */
  put(key: string, body: string, opts?: PutOptions): Promise<string>;
  delete(key: string, opts?: { ifMatch?: string }): Promise<void>;
  list(prefix: string): Promise<Entry[]>;
  /** Newest first. */
  versions(key: string, limit: number): Promise<Version[]>;
  getVersion(key: string, versionId: string): Promise<string | undefined>;
}

export class PreconditionFailed extends Error {
  constructor(key: string) {
    super(`${key} was changed by someone else`);
  }
}

/** The ETag S3 gives a single-part SSE-S3 object: the MD5 of its bytes. */
export const etagOf = (body: string) => createHash("md5").update(body).digest("hex");

/** Runs fn over items with bounded concurrency, keeping order. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!);
      }
    }),
  );
  return out;
}

/** A collection of JSON documents under one prefix, with an ETag-validated read cache. */
export class Docs<T> {
  private cache = new Map<string, { etag: string; value: T }>();
  constructor(
    private store: Store,
    readonly prefix: string,
  ) {}

  key(id: string) {
    return `${this.prefix}${id}.json`;
  }

  async get(id: string): Promise<{ value: T; etag: string } | undefined> {
    const obj = await this.store.get(this.key(id));
    return obj && { value: JSON.parse(obj.body) as T, etag: obj.etag };
  }

  put(id: string, value: T, opts: PutOptions = {}): Promise<string> {
    return this.store.put(this.key(id), JSON.stringify(value), { contentType: "application/json", ...opts });
  }

  delete(id: string) {
    return this.store.delete(this.key(id));
  }

  /** Lists every document. Only documents whose ETag changed since the last call are fetched. */
  async list(): Promise<T[]> {
    const entries = await this.store.list(this.prefix);
    const values = await mapLimit(entries, 50, async (e) => {
      const hit = this.cache.get(e.key);
      if (hit?.etag === e.etag) return hit;
      const obj = await this.store.get(e.key);
      return obj && { etag: obj.etag, value: JSON.parse(obj.body) as T };
    });
    this.cache = new Map(entries.flatMap((e, i) => (values[i] ? [[e.key, values[i]] as const] : [])));
    return [...this.cache.values()].map((v) => v.value);
  }
}

export class LockTimeout extends Error {
  constructor() {
    super("Another publish is in progress. Try again in a few seconds.");
  }
}

/**
 * Runs fn while holding a lease stored as an object. `leaseMs` must be longer than the
 * holder can live (the Lambda timeout), so an expired lease always means a dead holder.
 */
export async function withLock<T>(
  store: Store,
  key: string,
  opts: { leaseMs: number; waitMs: number },
  fn: () => Promise<T>,
): Promise<T> {
  const owner = randomUUID();
  const giveUp = Date.now() + opts.waitMs;
  let etag: string | undefined;
  while (!etag) {
    const lease = JSON.stringify({ owner, expires: Date.now() + opts.leaseMs });
    try {
      etag = await store.put(key, lease, { ifAbsent: true });
    } catch (e) {
      if (!(e instanceof PreconditionFailed)) throw e;
      const current = await store.get(key);
      if (!current) continue;
      const held = JSON.parse(current.body) as { owner: string; expires: number };
      if (held.owner === owner) {
        etag = current.etag; // our write landed but an SDK retry reported a conflict
      } else if (held.expires < Date.now()) {
        etag = await store.put(key, lease, { ifMatch: current.etag }).catch((err) => {
          if (err instanceof PreconditionFailed) return undefined;
          throw err;
        });
      }
      if (!etag) {
        if (Date.now() > giveUp) throw new LockTimeout();
        await new Promise((r) => setTimeout(r, 150 + Math.random() * 150));
      }
    }
  }
  try {
    return await fn();
  } finally {
    // If this fails the lease simply expires.
    await store.delete(key, { ifMatch: etag }).catch((e) => console.warn("lock release failed", e));
  }
}

interface MemObject {
  body: string;
  etag: string;
  lastModified: string;
  versionId: string;
}

/** In-memory Store with S3 semantics for tests and local development, optionally saved to a file. */
export class MemoryStore implements Store {
  /** Newest version last; a deleted object ends with null. */
  private objects = new Map<string, (MemObject | null)[]>();
  readonly meta = new Map<string, PutOptions>();

  constructor(private file?: string) {
    if (file && existsSync(file)) this.objects = new Map(JSON.parse(readFileSync(file, "utf8")));
  }
  private save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify([...this.objects]));
  }
  private current(key: string) {
    return this.objects.get(key)?.at(-1) ?? undefined;
  }

  async get(key: string) {
    const o = this.current(key);
    return o && { body: o.body, etag: o.etag };
  }
  async put(key: string, body: string, opts: PutOptions = {}) {
    const cur = this.current(key);
    if ((opts.ifAbsent && cur) || (opts.ifMatch && cur?.etag !== opts.ifMatch)) throw new PreconditionFailed(key);
    const etag = etagOf(body);
    const history = this.objects.get(key) ?? [];
    history.push({ body, etag, lastModified: new Date().toISOString(), versionId: randomUUID() });
    this.objects.set(key, history);
    this.meta.set(key, opts);
    this.save();
    return etag;
  }
  async delete(key: string, opts: { ifMatch?: string } = {}) {
    const cur = this.current(key);
    if (!cur) return;
    if (opts.ifMatch && cur.etag !== opts.ifMatch) throw new PreconditionFailed(key);
    this.objects.get(key)!.push(null);
    this.save();
  }
  async list(prefix: string) {
    return [...this.objects.keys()]
      .filter((k) => k.startsWith(prefix) && this.current(k))
      .sort()
      .map((key) => {
        const o = this.current(key)!;
        return { key, etag: o.etag, size: Buffer.byteLength(o.body), lastModified: o.lastModified };
      });
  }
  async versions(key: string, limit: number) {
    return (this.objects.get(key) ?? [])
      .filter((o) => o !== null)
      .reverse()
      .slice(0, limit)
      .map(({ versionId, lastModified }) => ({ versionId, lastModified }));
  }
  async getVersion(key: string, versionId: string) {
    return this.objects.get(key)?.find((o) => o?.versionId === versionId)?.body;
  }
}
