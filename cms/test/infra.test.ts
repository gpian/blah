import { readFileSync } from "node:fs";
import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { describe, expect, it } from "vitest";
import { RegistryStack } from "../infra/registry-stack.ts";
import { TenantStack } from "../infra/tenant-stack.ts";
import { parseTenant, TenantDirectory, TenantRegistry } from "../src/tenants.ts";
import { MemoryStore } from "../src/store.ts";

const base = { id: "acme", siteName: "Acme", adminEmail: "a@acme.com" };
const example = JSON.parse(readFileSync(new URL("../tenants/example.json", import.meta.url), "utf8"));
const synth = (config: object, name = "T") =>
  Template.fromStack(
    // Bundling is covered by the synth below that does not skip it.
    new TenantStack(new App({ context: { "aws:cdk:bundling-stacks": name === "Bundled" ? ["Bundled"] : [] } }), name, {
      tenant: parseTenant(config, "test"),
      env: { account: "111111111111", region: "us-east-1" },
    }),
  );

describe("TenantStack", () => {
  const t = synth(base, "Bundled");
  const full = synth(example);

  it("keeps every bucket private and gives the public site no way to the content bucket", () => {
    const buckets = Object.entries(t.findResources("AWS::S3::Bucket"));
    expect(buckets).toHaveLength(4);
    for (const [, b] of buckets) {
      expect(b.Properties.PublicAccessBlockConfiguration).toEqual({
        BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true,
      });
    }
    const contentId = buckets.find(([id]) => id.startsWith("Content"))![0];
    expect(JSON.stringify(t.findResources("AWS::CloudFront::Distribution"))).not.toContain(contentId);
    const policy = Object.values(t.findResources("AWS::S3::BucketPolicy")).find((p) => p.Properties.Bucket.Ref === contentId)!;
    expect(JSON.stringify(policy)).not.toContain("cloudfront.amazonaws.com");
  });

  it("requires a Cognito token on every API route", () => {
    const routes = Object.values(t.findResources("AWS::ApiGatewayV2::Route"));
    expect(routes.length).toBeGreaterThan(0);
    for (const r of routes) expect(r.Properties.AuthorizationType).toBe("JWT");
    t.hasResourceProperties("AWS::Cognito::UserPool", { AdminCreateUserConfig: { AllowAdminCreateUserOnly: true } });
  });

  it("serves the admin and the site from different distributions", () => {
    t.resourceCountIs("AWS::CloudFront::Distribution", 2);
    t.hasResourceProperties("AWS::CloudFront::ResponseHeadersPolicy", {
      ResponseHeadersPolicyConfig: { SecurityHeadersConfig: { ContentSecurityPolicy: Match.objectLike({ Override: true }) } },
    });
  });

  it("grants the function only this tenant's resources", () => {
    const policies = Object.entries(t.findResources("AWS::IAM::Policy")).filter(([id]) => id.startsWith("ApiFn"));
    expect(policies).toHaveLength(1);
    for (const s of policies[0]![1].Properties.PolicyDocument.Statement) {
      expect(JSON.stringify(s.Action)).not.toContain(":*");
      expect([s.Resource].flat(), JSON.stringify(s)).not.toContain("*");
    }
  });

  it("keeps the function's timeout below the publish lock's lease", () => {
    t.hasResourceProperties("AWS::Lambda::Function", { Environment: { Variables: Match.objectLike({ SITE_NAME: "Acme" }) }, Timeout: 29 });
  });

  it("keeps or deletes data as configured", () => {
    const policy = (x: Template, id: string) =>
      Object.entries({ ...x.findResources("AWS::S3::Bucket"), ...x.findResources("AWS::Cognito::UserPool") })
        .filter(([k]) => new RegExp(`^${id}[0-9A-F]{8}$`).test(k)).map(([, b]) => b.DeletionPolicy);
    const gone = synth({ ...base, retainData: false });
    for (const id of ["Content", "Media", "Users"]) {
      expect(policy(t, id), id).toEqual(["Retain"]);
      expect(policy(gone, id), id).toEqual(["Delete"]);
    }
    expect(policy(t, "Site")).toEqual(["Delete"]);
  });

  it("sets up domains, certificate and DNS from a hosted zone", () => {
    full.hasResourceProperties("AWS::CertificateManager::Certificate", {
      DomainName: "example.com", SubjectAlternativeNames: ["www.example.com", "admin.example.com"],
    });
    full.resourceCountIs("AWS::Route53::RecordSet", 6);
    full.hasResourceProperties("AWS::CloudFront::Distribution", { DistributionConfig: { Aliases: ["example.com", "www.example.com"] } });
    full.hasResourceProperties("AWS::Lambda::Function", { Environment: { Variables: Match.objectLike({ SITE_URL: "https://example.com" }) } });
    t.resourceCountIs("AWS::Route53::RecordSet", 0);
  });
});

it("rejects a theme that does not exist before anything is deployed", () => {
  expect(() => synth({ ...base, theme: "nope" })).toThrow("no built-in theme named nope");
});

describe("RegistryStack", () => {
  it("publishes the bucket name where the tools look for it", () => {
    const t = Template.fromStack(new RegistryStack(new App(), "R"));
    t.hasResourceProperties("AWS::SSM::Parameter", { Name: "/cms/registry-bucket" });
    t.hasResource("AWS::S3::Bucket", { DeletionPolicy: "Retain", Properties: { VersioningConfiguration: { Status: "Enabled" } } });
  });
});

describe("tenant configuration", () => {
  it.each([
    ["an unknown key", { sitename: "x" }, "sitename"],
    ["a domain without a certificate", { domainName: "acme.com" }, "certificateArn"],
    ["an automatic certificate outside us-east-1", { domainName: "acme.com", hostedZoneId: "Z", hostedZoneName: "acme.com", region: "eu-west-1" }, "us-east-1"],
    ["a domain outside the zone", { domainName: "notacme.com", hostedZoneId: "Z", hostedZoneName: "acme.com", region: "us-east-1" }, "not in this zone"],
    ["a certificate from another region", { certificateArn: "arn:aws:acm:eu-west-1:111111111111:certificate/x" }, "us-east-1"],
    ["the same domain twice", { domainName: "a.com", adminDomainName: "a.com", certificateArn: "arn:aws:acm:us-east-1:111111111111:certificate/x" }, "differ"],
  ])("rejects %s", (_, extra, message) => {
    expect(() => parseTenant({ ...base, ...extra }, "test")).toThrow(message);
  });

  it("stores tenants as given, never overwrites by accident, and lists them", async () => {
    const r = new TenantRegistry(new MemoryStore());
    await r.put(base, undefined);
    await expect(r.put(base, undefined)).rejects.toThrow("already exists");
    const first = (await r.get("acme"))!;
    expect(first.raw).toEqual(base);
    await r.put({ ...base, siteName: "New" }, first.etag);
    await expect(r.put(base, first.etag)).rejects.toThrow("changed by someone else");
    expect((await r.list()).map((t) => [t.siteName, t.retainData])).toEqual([["New", true]]);
  });

  it("reads a directory of files", async () => {
    const dir = new URL("../tenants", import.meta.url).pathname;
    expect((await new TenantDirectory(dir).list()).map((t) => t.id)).toContain("example");
  });
});

describe("site router", () => {
  const source = readFileSync(new URL("../infra/site-router.js", import.meta.url), "utf8")
    .replace("__PRIMARY_HOST__", "acme.com").replace("__REDIRECT_HOSTS__", "www.acme.com");
  const handler = new Function(`${source}; return handler;`)();
  const go = (uri: string, host = "acme.com", querystring = {}) => {
    const r = handler({ request: { uri, querystring, headers: { host: { value: host } } } });
    return r.statusCode ? `${r.statusCode} ${r.headers.location.value}` : r.uri;
  };
  it.each([
    ["/", "/index.html"],
    ["/about/", "/about/index.html"],
    ["/about", "301 /about/"],
    ["/feed.xml", "/feed.xml"],
    ["/v1.2/notes", "301 /v1.2/notes/"],
    ["//evil.com", "301 /evil.com"],
    ["//evil", "301 /evil/"],
    ["/\\evil", "301 /evil/"],
  ])("%s -> %s", (uri, expected) => expect(go(uri)).toBe(expected));
  it("sends extra domains to the main one, keeping path and query", () => {
    expect(go("/about", "www.acme.com", { a: { value: "1" }, b: { value: "", multiValue: [{ value: "" }, { value: "2" }] } }))
      .toBe("301 https://acme.com/about/?a=1&b&b=2");
    expect(go("//evil.com", "www.acme.com")).toBe("301 https://acme.com/evil.com");
  });
});
