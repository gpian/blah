/**
 * Listing specs -> Inventory API payloads, and the plan / stage / publish workflow.
 *
 * - plan:    validate specs and build payloads. No API calls.
 * - stage:   create/replace the inventory item and an UNPUBLISHED offer. Nothing goes live.
 * - publish: publish staged offers. Requires explicit approval and named SKUs.
 */
import { readFileSync } from "node:fs";
import { parse as parseYaml } from "yaml";
import type { EbayClient } from "./client.ts";
import { checkWriteAllowed, requireSettings, type Settings } from "./config.ts";

export const TITLE_MAX = 80; // Product.title max length per the Inventory API contract
const KINDS = ["set", "minifig"] as const;

export class SpecError extends Error {}

export interface ListingSpec {
  sku: string;
  kind: (typeof KINDS)[number];
  itemNumber: string; // BrickLink-style number, e.g. 75192-1 or sw0001
  title: string;
  description: string;
  condition: string; // Inventory API ConditionEnum, e.g. NEW, USED_EXCELLENT
  priceCents: number;
  categoryId: string;
  images: string[];
  quantity: number;
  conditionDescription: string;
  aspects: Record<string, string[]>;
}

type Raw = Record<string, unknown>;

/** Accepts snake_case keys (as in the YAML files) and camelCase. */
export function parseSpec(raw: Raw, defaults: Raw = {}): ListingSpec {
  const d: Raw = { ...defaults, ...raw };
  const get = (snake: string, camel = snake) => d[snake] ?? d[camel];
  const sku = String(get("sku") ?? "").trim();
  const where = `listing ${sku || "(no sku)"}`;
  const need = (snake: string, camel = snake): unknown => {
    const v = get(snake, camel);
    if (v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0)) {
      throw new SpecError(`${where}: missing '${snake}'`);
    }
    return v;
  };

  const kind = String(need("kind")).toLowerCase();
  if (!(KINDS as readonly string[]).includes(kind)) {
    throw new SpecError(`${where}: kind must be one of ${KINDS.join(", ")}`);
  }
  const title = String(need("title")).trim();
  if (title.length > TITLE_MAX) {
    throw new SpecError(`${where}: title is ${title.length} chars, max ${TITLE_MAX}`);
  }
  const priceText = String(need("price")).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(priceText) || Number(priceText) <= 0) {
    throw new SpecError(`${where}: price must be a positive amount with at most 2 decimals`);
  }
  const [whole, frac = ""] = priceText.split(".");
  const priceCents = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  const quantity = Number(get("quantity") ?? 1);
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new SpecError(`${where}: quantity must be a whole number >= 1`);
  }
  const images = need("images");
  if (!Array.isArray(images) || !images.every((u) => String(u).startsWith("https://"))) {
    throw new SpecError(`${where}: images must be a list of https:// URLs`);
  }
  const aspects: Record<string, string[]> = {};
  for (const [k, v] of Object.entries((d.aspects as Raw | undefined) ?? {})) {
    aspects[k] = (Array.isArray(v) ? v : [v]).map(String);
  }
  aspects.Brand ??= ["LEGO"];

  return {
    sku,
    kind: kind as ListingSpec["kind"],
    itemNumber: String(need("item_number", "itemNumber")),
    title,
    description: String(need("description")),
    condition: String(need("condition")).toUpperCase(),
    priceCents,
    categoryId: String(need("category_id", "categoryId")),
    images: images.map(String),
    quantity,
    conditionDescription: String(get("condition_description", "conditionDescription") ?? ""),
    aspects,
  };
}

export function parseSpecs(doc: { defaults?: Raw; listings?: Raw[] }): ListingSpec[] {
  const specs = (doc.listings ?? []).map((x) => parseSpec(x, doc.defaults ?? {}));
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const s of specs) (seen.has(s.sku) ? dupes : seen).add(s.sku);
  if (dupes.size) throw new SpecError(`duplicate SKUs: ${[...dupes].sort().join(", ")}`);
  return specs;
}

export function loadSpecs(path: string): ListingSpec[] {
  return parseSpecs((parseYaml(readFileSync(path, "utf8")) ?? {}) as Parameters<typeof parseSpecs>[0]);
}

const money = (cents: number) => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;

export function inventoryItem(spec: ListingSpec) {
  return {
    availability: { shipToLocationAvailability: { quantity: spec.quantity } },
    condition: spec.condition,
    ...(spec.conditionDescription ? { conditionDescription: spec.conditionDescription } : {}),
    product: {
      title: spec.title,
      description: spec.description,
      imageUrls: spec.images,
      aspects: spec.aspects,
      brand: "LEGO",
    },
  };
}

export function offer(spec: ListingSpec, s: Settings) {
  return {
    sku: spec.sku,
    marketplaceId: s.marketplaceId,
    format: "FIXED_PRICE",
    availableQuantity: spec.quantity,
    categoryId: spec.categoryId,
    listingDescription: spec.description,
    listingPolicies: {
      fulfillmentPolicyId: s.fulfillmentPolicyId,
      paymentPolicyId: s.paymentPolicyId,
      returnPolicyId: s.returnPolicyId,
    },
    merchantLocationKey: s.merchantLocationKey,
    pricingSummary: { price: { value: money(spec.priceCents), currency: s.currency } },
  };
}

export function plan(specs: ListingSpec[], s: Settings) {
  return specs.map((spec) => ({
    sku: spec.sku,
    inventoryItem: inventoryItem(spec),
    offer: offer(spec, s),
  }));
}

export interface Result {
  sku: string;
  action: "staged" | "updated" | "published" | "skipped";
  offerId?: string;
  listingId?: string;
  reason?: string;
}

const log = (msg: string, data: object) =>
  console.log(JSON.stringify({ msg, ...data, at: new Date().toISOString() }));

/** Create/replace inventory items and unpublished offers. Never publishes. */
export async function stage(specs: ListingSpec[], s: Settings, client: EbayClient): Promise<Result[]> {
  checkWriteAllowed(s);
  requireSettings(s, "fulfillmentPolicyId", "paymentPolicyId", "returnPolicyId", "merchantLocationKey");
  const results: Result[] = [];
  for (const spec of specs) {
    const existing = await client.getOffers(spec.sku);
    const published = existing.find((o) => o.status === "PUBLISHED");
    if (published) {
      results.push({ sku: spec.sku, action: "skipped", offerId: published.offerId,
                     reason: "already has a published offer" });
      continue;
    }
    await client.putInventoryItem(spec.sku, inventoryItem(spec));
    const offerId = existing[0]?.offerId ?? (await client.createOffer(offer(spec, s)));
    const action = existing[0] ? "updated" : "staged";
    log("staged", { env: s.env, sku: spec.sku, offerId, action });
    results.push({ sku: spec.sku, action, offerId });
  }
  return results;
}

/** Publish the unpublished offers for the given SKUs. This makes listings live. */
export async function publish(
  skus: string[],
  s: Settings,
  client: EbayClient,
  opts: { approved: boolean },
): Promise<Result[]> {
  if (opts.approved !== true) throw new Error("Publishing needs explicit approval (--approve).");
  if (!skus.length) throw new Error("Name the SKUs to publish.");
  checkWriteAllowed(s);
  const results: Result[] = [];
  for (const sku of skus) {
    const offers = await client.getOffers(sku);
    const unpublished = offers.find((o) => o.status === "UNPUBLISHED");
    if (!unpublished) {
      results.push({ sku, action: "skipped", reason: "no unpublished offer (stage it first?)" });
      continue;
    }
    const listingId = await client.publishOffer(unpublished.offerId);
    log("PUBLISHED", { env: s.env, sku, offerId: unpublished.offerId, listingId });
    results.push({ sku, action: "published", offerId: unpublished.offerId, listingId });
  }
  return results;
}
