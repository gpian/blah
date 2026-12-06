import { TokenProvider } from "../src/auth.ts";
import { EbayClient, type Offer } from "../src/client.ts";
import { makeSettings, type Settings } from "../src/config.ts";

export const settings = (o: Partial<Settings> = {}) =>
  makeSettings({
    clientId: "cid", clientSecret: "sec", runame: "ru", refreshToken: "rt",
    fulfillmentPolicyId: "F1", paymentPolicyId: "P1", returnPolicyId: "R1",
    merchantLocationKey: "home", ...o,
  });

export interface Call { method: string; url: URL; headers: Record<string, string>; body?: string }

/** Fake eBay: records requests and serves a tiny in-memory offer store. */
export function fakeEbay(offers: Record<string, Offer[]> = {}) {
  const calls: Call[] = [];
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const fetchFn = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? "GET";
    calls.push({ method, url, headers: (init.headers ?? {}) as Record<string, string>,
                 body: init.body as string | undefined });
    const p = url.pathname;
    if (p.endsWith("/oauth2/token")) return json(200, { access_token: "AT", expires_in: 7200 });
    if (method === "GET" && p.endsWith("/offer")) {
      const found = offers[url.searchParams.get("sku")!];
      return found ? json(200, { offers: found }) : json(404, { errors: [] });
    }
    if (method === "PUT" && p.includes("/inventory_item/")) return new Response(null, { status: 204 });
    if (method === "POST" && p.endsWith("/offer")) {
      return json(201, { offerId: "O-" + JSON.parse(String(init.body)).sku });
    }
    if (p.endsWith("/publish")) return json(200, { listingId: "L-1" });
    return json(500, { unexpected: p });
  }) as typeof fetch;
  return { calls, fetchFn };
}

export const clientFor = (s: Settings, fetchFn: typeof fetch) =>
  new EbayClient(s, new TokenProvider(s, fetchFn), fetchFn);
