import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { consentUrl } from "../src/auth.ts";
import { apiBase, ConfigError, settingsFrom } from "../src/config.ts";
import { loadSpecs, parseSpec, plan, publish, SpecError, stage } from "../src/listings.ts";
import { clientFor, fakeEbay, settings } from "./fakes.ts";

const EXAMPLE = fileURLToPath(new URL("../examples/listings.yaml", import.meta.url));

describe("specs", () => {
  it("loads the example and builds payloads", () => {
    const specs = loadSpecs(EXAMPLE);
    expect(specs.map((s) => s.sku)).toEqual(["SET-10305-1-NEW", "MINIFIG-SW0001-USED"]);
    expect(specs[1]!.categoryId).toBe("19001"); // per-listing override beats defaults
    const [first] = plan(specs, settings());
    expect(first!.offer.pricingSummary.price).toEqual({ value: "399.99", currency: "USD" });
    expect(first!.offer.format).toBe("FIXED_PRICE");
    expect(first!.inventoryItem.product.aspects.Brand).toEqual(["LEGO"]);
    expect(plan(specs, settings())[1]!.offer.pricingSummary.price.value).toBe("4.99");
  });

  const base = { sku: "A", kind: "set", item_number: "1-1", title: "t", description: "d",
                 condition: "NEW", price: 1, category_id: "1", images: ["https://x/y.jpg"] };
  it.each([
    [{ title: "x".repeat(81) }, "max 80"],
    [{ price: 0 }, "positive amount"],
    [{ price: "1.999" }, "at most 2 decimals"],
    [{ images: ["http://insecure.jpg"] }, "https://"],
    [{ kind: "bucket" }, "kind must be"],
    [{ condition: "" }, "missing 'condition'"],
    [{ quantity: 0 }, "quantity"],
  ])("rejects %o", (patch, msg) => {
    expect(() => parseSpec({ ...base, ...patch })).toThrow(SpecError);
    expect(() => parseSpec({ ...base, ...patch })).toThrow(msg);
  });

  it("formats prices exactly", () => {
    expect(plan([parseSpec({ ...base, price: "10.5" })], settings())[0]!.offer.pricingSummary.price.value)
      .toBe("10.50");
  });
});

describe("stage", () => {
  it("creates unpublished offers and never publishes", async () => {
    const { calls, fetchFn } = fakeEbay();
    const s = settings();
    const res = await stage(loadSpecs(EXAMPLE), s, clientFor(s, fetchFn));
    expect(res.map((r) => r.action)).toEqual(["staged", "staged"]);
    expect(calls.some((c) => c.url.pathname.endsWith("/publish"))).toBe(false);
    const put = calls.find((c) => c.method === "PUT")!;
    expect(put.headers["Content-Language"]).toBe("en-US");
    expect(put.headers.Authorization).toBe("Bearer AT");
    expect(put.url.origin).toBe("https://api.sandbox.ebay.com");
  });

  it("skips SKUs that are already published", async () => {
    const { calls, fetchFn } = fakeEbay({ "SET-10305-1-NEW": [{ offerId: "9", sku: "x", status: "PUBLISHED" }] });
    const s = settings();
    const res = await stage(loadSpecs(EXAMPLE).slice(0, 1), s, clientFor(s, fetchFn));
    expect(res[0]!.action).toBe("skipped");
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });
});

describe("publish", () => {
  it("requires approval", async () => {
    const { calls, fetchFn } = fakeEbay({ A: [{ offerId: "1", sku: "A", status: "UNPUBLISHED" }] });
    const s = settings();
    await expect(publish(["A"], s, clientFor(s, fetchFn), { approved: false })).rejects.toThrow("approval");
    expect(calls).toEqual([]);
    expect(await publish(["A"], s, clientFor(s, fetchFn), { approved: true })).toEqual([
      { sku: "A", action: "published", offerId: "1", listingId: "L-1" },
    ]);
  });

  it("blocks production writes without the flag", async () => {
    const s = settings({ env: "production" });
    const { calls, fetchFn } = fakeEbay({ A: [{ offerId: "1", sku: "A", status: "UNPUBLISHED" }] });
    await expect(publish(["A"], s, clientFor(s, fetchFn), { approved: true })).rejects.toThrow(ConfigError);
    await expect(stage(loadSpecs(EXAMPLE), s, clientFor(s, fetchFn))).rejects.toThrow("Production writes are disabled");
    expect(calls).toEqual([]);
  });
});

describe("config", () => {
  it("defaults to sandbox and builds the consent URL", () => {
    const s = settings();
    expect(apiBase(s)).toBe("https://api.sandbox.ebay.com");
    const url = consentUrl(s);
    expect(url.startsWith("https://auth.sandbox.ebay.com/oauth2/authorize?")).toBe(true);
    expect(url).toContain("sell.inventory");
    expect(url).toContain("redirect_uri=ru");
  });

  it("only allows production writes for the exact value true", () => {
    expect(settingsFrom({ EBAY_ENV: "production", EBAY_ALLOW_PRODUCTION_WRITES: "yes" }).allowProductionWrites).toBe(false);
    expect(() => settingsFrom({ EBAY_ENV: "prod" })).toThrow(ConfigError);
  });
});
