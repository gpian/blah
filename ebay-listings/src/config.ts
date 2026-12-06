/**
 * Settings. Locally they come from a .env file; in Lambda, from SSM Parameter Store
 * (see ssm.ts) plus a few non-secret environment variables set by the CDK stack.
 */
import { existsSync, readFileSync } from "node:fs";

export type EbayEnv = "sandbox" | "production";

// Production hosts come from eBay's OpenAPI contracts; sandbox hosts follow
// eBay's standard sandbox naming.
export const HOSTS: Record<EbayEnv, { api: string; auth: string }> = {
  sandbox: { api: "https://api.sandbox.ebay.com", auth: "https://auth.sandbox.ebay.com" },
  production: { api: "https://api.ebay.com", auth: "https://auth.ebay.com" },
};

export const SCOPES = [
  "https://api.ebay.com/oauth/api_scope",
  "https://api.ebay.com/oauth/api_scope/sell.inventory",
  "https://api.ebay.com/oauth/api_scope/sell.account",
];

/** Setting name -> environment variable / SSM parameter name. */
export const SETTING_KEYS = {
  clientId: "EBAY_CLIENT_ID",
  clientSecret: "EBAY_CLIENT_SECRET",
  runame: "EBAY_RUNAME",
  refreshToken: "EBAY_REFRESH_TOKEN",
  marketplaceId: "EBAY_MARKETPLACE_ID",
  contentLanguage: "EBAY_CONTENT_LANGUAGE",
  currency: "EBAY_CURRENCY",
  fulfillmentPolicyId: "EBAY_FULFILLMENT_POLICY_ID",
  paymentPolicyId: "EBAY_PAYMENT_POLICY_ID",
  returnPolicyId: "EBAY_RETURN_POLICY_ID",
  merchantLocationKey: "EBAY_MERCHANT_LOCATION_KEY",
} as const;

/** Parameters that must be stored as SecureString. */
export const SECRET_KEYS = ["EBAY_CLIENT_SECRET", "EBAY_REFRESH_TOKEN"] as const;

type StringSettingName = keyof typeof SETTING_KEYS;

export class ConfigError extends Error {}

export interface Settings extends Record<StringSettingName, string> {
  env: EbayEnv;
  allowProductionWrites: boolean;
}

const DEFAULTS: Partial<Record<StringSettingName, string>> = {
  marketplaceId: "EBAY_US",
  contentLanguage: "en-US",
  currency: "USD",
};

export function settingsFrom(vars: Record<string, string | undefined>): Settings {
  const env = (vars.EBAY_ENV ?? "sandbox").trim().toLowerCase();
  if (env !== "sandbox" && env !== "production") {
    throw new ConfigError(`EBAY_ENV must be sandbox or production, got "${env}"`);
  }
  const s = {
    env,
    allowProductionWrites: (vars.EBAY_ALLOW_PRODUCTION_WRITES ?? "").trim().toLowerCase() === "true",
  } as Settings;
  for (const [name, key] of Object.entries(SETTING_KEYS) as [StringSettingName, string][]) {
    s[name] = (vars[key] ?? "").trim() || DEFAULTS[name] || "";
  }
  return s;
}

export function makeSettings(overrides: Partial<Settings> = {}): Settings {
  return { ...settingsFrom({}), ...overrides };
}

export const apiBase = (s: Settings) => HOSTS[s.env].api;
export const authBase = (s: Settings) => HOSTS[s.env].auth;

export function requireSettings(s: Settings, ...names: StringSettingName[]): void {
  const missing = names.filter((n) => !s[n]).map((n) => SETTING_KEYS[n]);
  if (missing.length) throw new ConfigError(`Missing settings: ${missing.join(", ")}`);
}

/** Gate for anything that creates or changes data on the eBay account. */
export function checkWriteAllowed(s: Settings): void {
  if (s.env === "production" && !s.allowProductionWrites) {
    throw new ConfigError(
      "Production writes are disabled. Set EBAY_ALLOW_PRODUCTION_WRITES=true to enable.",
    );
  }
}

/** Minimal .env parser: KEY=VALUE lines, # comments, optional quotes. */
export function readDotenv(path: string): Record<string, string> {
  if (!existsSync(path)) return {};
  const out: Record<string, string> = {};
  for (const raw of readFileSync(path, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const i = line.indexOf("=");
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}
