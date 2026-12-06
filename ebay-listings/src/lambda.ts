/**
 * AWS Lambda entry point.
 *
 * Event shapes:
 *   { "action": "plan",    "defaults": {...}, "listings": [...] }
 *   { "action": "stage",   "defaults": {...}, "listings": [...] }
 *   { "action": "publish", "skus": ["..."], "approved": true }
 *
 * EBAY_ENV, EBAY_ALLOW_PRODUCTION_WRITES and EBAY_SSM_PREFIX come from the function's
 * environment (set by the CDK stack). Everything else is read from SSM Parameter Store.
 */
import { TokenProvider } from "./auth.ts";
import { EbayClient } from "./client.ts";
import { settingsFrom, type Settings } from "./config.ts";
import { parseSpecs, plan, publish, stage } from "./listings.ts";
import { defaultPrefix, loadSsmParameters } from "./ssm.ts";

const GATE_KEYS = new Set(["EBAY_ENV", "EBAY_ALLOW_PRODUCTION_WRITES"]);
const CACHE_MS = 5 * 60_000;
let cached: { at: number; settings: Settings } | undefined;

async function loadSettings(): Promise<Settings> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.settings;
  const env = process.env.EBAY_ENV ?? "sandbox";
  const params = await loadSsmParameters(process.env.EBAY_SSM_PREFIX ?? defaultPrefix(env));
  // The environment and production gate are fixed by the deployment, never by SSM.
  for (const k of GATE_KEYS) delete params[k];
  const settings = settingsFrom({ ...process.env, ...params });
  cached = { at: Date.now(), settings };
  return settings;
}

export interface ListingEvent {
  action: "plan" | "stage" | "publish";
  defaults?: Record<string, unknown>;
  listings?: Record<string, unknown>[];
  skus?: string[];
  approved?: boolean;
}

export async function handler(event: ListingEvent) {
  const s = await loadSettings();
  switch (event.action) {
    case "plan":
      return { env: s.env, plan: plan(parseSpecs(event), s) };
    case "stage": {
      const specs = parseSpecs(event);
      return { env: s.env, results: await stage(specs, s, new EbayClient(s, new TokenProvider(s))) };
    }
    case "publish":
      return {
        env: s.env,
        results: await publish(event.skus ?? [], s, new EbayClient(s, new TokenProvider(s)), {
          approved: event.approved === true,
        }),
      };
    default:
      throw new Error(`unknown action ${JSON.stringify((event as { action?: unknown }).action)}`);
  }
}
