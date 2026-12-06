/** eBay OAuth (authorization code grant) for a seller user token. */
import { apiBase, authBase, requireSettings, SCOPES, type Settings } from "./config.ts";

export type FetchFn = typeof fetch;

export class AuthError extends Error {}

const basic = (s: Settings) =>
  "Basic " + Buffer.from(`${s.clientId}:${s.clientSecret}`).toString("base64");

/** URL the seller opens once to grant this app access. */
export function consentUrl(s: Settings, state = ""): string {
  requireSettings(s, "clientId", "runame");
  const params = new URLSearchParams({
    client_id: s.clientId,
    redirect_uri: s.runame,
    response_type: "code",
    scope: SCOPES.join(" "),
  });
  if (state) params.set("state", state);
  return `${authBase(s)}/oauth2/authorize?${params}`;
}

export interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  refresh_token_expires_in?: number;
}

async function tokenRequest(s: Settings, data: Record<string, string>, fetchFn: FetchFn) {
  requireSettings(s, "clientId", "clientSecret");
  const resp = await fetchFn(`${apiBase(s)}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: basic(s),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(data).toString(),
  });
  if (resp.status !== 200) {
    throw new AuthError(`Token request failed (${resp.status}): ${await resp.text()}`);
  }
  return (await resp.json()) as TokenResponse;
}

/** Swap the consent code for an access token and a long-lived refresh token. */
export function exchangeCode(s: Settings, code: string, fetchFn: FetchFn = fetch) {
  requireSettings(s, "runame");
  return tokenRequest(
    s,
    { grant_type: "authorization_code", code, redirect_uri: s.runame },
    fetchFn,
  );
}

/** Mints and caches access tokens from the refresh token. */
export class TokenProvider {
  private token?: string;
  private expiresAt = 0;

  constructor(
    private readonly s: Settings,
    private readonly fetchFn: FetchFn = fetch,
  ) {}

  async get(): Promise<string> {
    if (this.token && Date.now() < this.expiresAt - 60_000) return this.token;
    requireSettings(this.s, "refreshToken");
    const body = await tokenRequest(
      this.s,
      { grant_type: "refresh_token", refresh_token: this.s.refreshToken, scope: SCOPES.join(" ") },
      this.fetchFn,
    );
    this.token = body.access_token;
    this.expiresAt = Date.now() + (body.expires_in ?? 7200) * 1000;
    return this.token;
  }
}
