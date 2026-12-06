/**
 * Thin clients for the eBay Sell Inventory and Account APIs.
 *
 * Paths, required headers and scopes checked against eBay's OpenAPI contracts
 * (sell_inventory_v1_oas3.json v1.18.5, sell_account_v1_oas3.json).
 */
import type { FetchFn, TokenProvider } from "./auth.ts";
import { apiBase, type Settings } from "./config.ts";

export class EbayApiError extends Error {
  constructor(
    readonly method: string,
    readonly path: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`${method} ${path} -> ${status}: ${typeof body === "string" ? body : JSON.stringify(body)}`);
  }
}

export interface Offer {
  offerId: string;
  sku: string;
  status?: "PUBLISHED" | "UNPUBLISHED";
  [k: string]: unknown;
}

export interface Policy {
  id: string | undefined;
  name: string | undefined;
}

const INV = "/sell/inventory/v1";
const ACC = "/sell/account/v1";
const enc = encodeURIComponent;

export class EbayClient {
  constructor(
    private readonly s: Settings,
    private readonly tokens: TokenProvider,
    private readonly fetchFn: FetchFn = fetch,
  ) {}

  private async request<T = unknown>(
    method: string,
    path: string,
    opts: { json?: unknown; query?: Record<string, string>; contentLanguage?: boolean } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${await this.tokens.get()}`,
      Accept: "application/json",
    };
    if (opts.json !== undefined) headers["Content-Type"] = "application/json";
    if (opts.contentLanguage) headers["Content-Language"] = this.s.contentLanguage;
    const qs = opts.query ? `?${new URLSearchParams(opts.query)}` : "";
    const resp = await this.fetchFn(apiBase(this.s) + path + qs, {
      method,
      headers,
      body: opts.json === undefined ? undefined : JSON.stringify(opts.json),
    });
    const text = await resp.text();
    if (resp.status >= 400) {
      let body: unknown = text;
      try {
        body = JSON.parse(text);
      } catch {}
      throw new EbayApiError(method, path, resp.status, body);
    }
    return (text ? JSON.parse(text) : undefined) as T;
  }

  // --- Inventory API ---

  async putInventoryItem(sku: string, item: object): Promise<void> {
    await this.request("PUT", `${INV}/inventory_item/${enc(sku)}`, { json: item, contentLanguage: true });
  }

  getInventoryItem(sku: string) {
    return this.request<Record<string, unknown>>("GET", `${INV}/inventory_item/${enc(sku)}`);
  }

  async createOffer(offer: object): Promise<string> {
    const body = await this.request<{ offerId: string }>("POST", `${INV}/offer`, {
      json: offer,
      contentLanguage: true,
    });
    return body.offerId;
  }

  /** Offers for a SKU on the configured marketplace; [] if there are none (eBay answers 404). */
  async getOffers(sku: string): Promise<Offer[]> {
    try {
      const body = await this.request<{ offers?: Offer[] }>("GET", `${INV}/offer`, {
        query: { sku, marketplace_id: this.s.marketplaceId },
      });
      return body?.offers ?? [];
    } catch (e) {
      if (e instanceof EbayApiError && e.status === 404) return [];
      throw e;
    }
  }

  async publishOffer(offerId: string): Promise<string> {
    const body = await this.request<{ listingId: string }>("POST", `${INV}/offer/${enc(offerId)}/publish`);
    return body.listingId;
  }

  withdrawOffer(offerId: string) {
    return this.request<{ listingId: string }>("POST", `${INV}/offer/${enc(offerId)}/withdraw`);
  }

  async createLocation(key: string, location: object): Promise<void> {
    await this.request("POST", `${INV}/location/${enc(key)}`, { json: location });
  }

  // --- Account API (business policies) ---

  async getPolicies(): Promise<Record<"fulfillment" | "payment" | "return", Policy[]>> {
    const query = { marketplace_id: this.s.marketplaceId };
    const out = {} as Record<"fulfillment" | "payment" | "return", Policy[]>;
    for (const kind of ["fulfillment", "payment", "return"] as const) {
      const body = await this.request<Record<string, Record<string, string>[] | undefined>>(
        "GET",
        `${ACC}/${kind}_policy`,
        { query },
      );
      out[kind] = (body?.[`${kind}Policies`] ?? []).map((p) => ({
        id: p[`${kind}PolicyId`],
        name: p.name,
      }));
    }
    return out;
  }
}
