import { afterEach, describe, expect, it, vi } from "vitest";
import { loadSsmParameters } from "../src/ssm.ts";

describe("loadSsmParameters", () => {
  it("strips the prefix and follows pagination", async () => {
    const pages = [
      { Parameters: [{ Name: "/ebay-listings/sandbox/EBAY_CLIENT_ID", Value: "cid" }], NextToken: "n" },
      { Parameters: [{ Name: "/ebay-listings/sandbox/EBAY_REFRESH_TOKEN", Value: "rt" }] },
    ];
    const send = vi.fn(async () => pages.shift()!);
    const out = await loadSsmParameters("/ebay-listings/sandbox", { send } as never);
    expect(out).toEqual({ EBAY_CLIENT_ID: "cid", EBAY_REFRESH_TOKEN: "rt" });
    expect(send).toHaveBeenCalledTimes(2);
    const input = (send.mock.calls[0] as unknown as [{ input: Record<string, unknown> }])[0].input;
    expect(input).toMatchObject({ Path: "/ebay-listings/sandbox/", WithDecryption: true });
  });
});

describe("lambda handler", () => {
  afterEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.doUnmock("../src/ssm.ts");
  });

  it("ignores production gate values stored in SSM", async () => {
    vi.stubEnv("EBAY_ENV", "production");
    vi.stubEnv("EBAY_ALLOW_PRODUCTION_WRITES", "false");
    vi.doMock("../src/ssm.ts", () => ({
      defaultPrefix: (e: string) => `/ebay-listings/${e}/`,
      loadSsmParameters: async () => ({
        EBAY_ENV: "sandbox", EBAY_ALLOW_PRODUCTION_WRITES: "true",
        EBAY_CLIENT_ID: "cid", EBAY_CLIENT_SECRET: "s", EBAY_REFRESH_TOKEN: "r",
      }),
    }));
    const { handler } = await import("../src/lambda.ts");
    await expect(handler({ action: "publish", skus: ["A"], approved: true }))
      .rejects.toThrow("Production writes are disabled");
    const out = await handler({ action: "plan", listings: [] });
    expect(out).toEqual({ env: "production", plan: [] });
  });
});
