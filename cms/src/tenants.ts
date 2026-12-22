/**
 * Tenant configuration: one JSON document per tenant in the registry bucket.
 * The CDK app turns each document into one independent stack.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { S3Client } from "@aws-sdk/client-s3";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { z } from "zod";
import { S3Store } from "./s3-store.ts";
import { Docs, PreconditionFailed, type Store } from "./store.ts";

/** Written by the registry stack; tells the CLI and the CDK app where the registry is. */
export const REGISTRY_PARAMETER = "/cms/registry-bucket";

const domain = z
  .string()
  .toLowerCase()
  .regex(/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/, "not a domain name");

export const TenantConfig = z
  .strictObject({
    /** Names the stack (Cms-<id>). Changing it means a new site. */
    id: z.string().regex(/^[a-z][a-z0-9-]{0,29}$/, "use lowercase letters, digits and hyphens, at most 30"),
    /** Initial site title; editable in the admin afterwards. */
    siteName: z.string().trim().min(1).max(200),
    /** Gets the first admin account and an invitation by email. */
    adminEmail: z.email().toLowerCase(),
    /** Default: the account and region of the credentials used to deploy. */
    account: z.string().regex(/^\d{12}$/).optional(),
    region: z.string().regex(/^[a-z]{2}(-[a-z]+)+-\d$/).optional(),
    /** Initial theme; changeable in the admin afterwards. */
    theme: z.string().default("starter"),
    domainName: domain.optional(),
    /** Extra host names, such as www, that redirect to domainName. */
    redirectDomains: z.array(domain).default([]),
    adminDomainName: domain.optional(),
    /** ACM certificate in us-east-1 covering every domain above. */
    certificateArn: z.string().regex(/^arn:aws[a-z-]*:acm:us-east-1:\d{12}:certificate\/.+$/, "must be an ACM certificate in us-east-1").optional(),
    /** Route 53 zone in the tenant's account. DNS records are created in it, and a certificate if none is given. */
    hostedZoneId: z.string().optional(),
    hostedZoneName: domain.optional(),
    /** Keep content, media and users when the stack is destroyed. */
    retainData: z.boolean().default(true),
    maxUploadMb: z.int().min(1).max(5000).default(50),
    tags: z.record(z.string(), z.string()).default({}),
  })
  .superRefine((t, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    const domains = [t.domainName, t.adminDomainName, ...t.redirectDomains].filter((d) => d !== undefined);
    if (new Set(domains).size !== domains.length) issue("redirectDomains", "domains must differ from each other");
    if (t.redirectDomains.length && !t.domainName) issue("redirectDomains", "needs domainName");
    if (!t.hostedZoneId !== !t.hostedZoneName) issue("hostedZoneId", "hostedZoneId and hostedZoneName go together");
    if (domains.length && !t.certificateArn) {
      if (!t.hostedZoneId) issue("certificateArn", "custom domains need certificateArn, or a hosted zone to create one in");
      else if (t.region !== "us-east-1") {
        issue("certificateArn", 'CloudFront needs a certificate in us-east-1: set region to "us-east-1" or give a certificateArn');
      }
    }
    if (t.hostedZoneName) {
      for (const d of domains) {
        if (d !== t.hostedZoneName && !d.endsWith(`.${t.hostedZoneName}`)) issue("hostedZoneName", `${d} is not in this zone`);
      }
    }
  });
export type TenantConfig = z.infer<typeof TenantConfig>;

export const stackName = (tenantId: string) => `Cms-${tenantId}`;

export function parseTenant(json: unknown, source: string): TenantConfig {
  const r = TenantConfig.safeParse(json);
  if (r.success) return r.data;
  throw new Error(`${source}: ${r.error.issues.map((i) => `${i.path.join(".") || "config"}: ${i.message}`).join("; ")}`);
}

export interface TenantSource {
  list(): Promise<TenantConfig[]>;
}

export class TenantRegistry implements TenantSource {
  private docs: Docs<unknown>;
  constructor(store: Store) {
    this.docs = new Docs(store, "tenants/");
  }
  async list() {
    const all = (await this.docs.list()).map((t) => parseTenant(t, `tenant ${(t as { id?: string }).id}`));
    return all.sort((a, b) => a.id.localeCompare(b.id));
  }
  /** Not validated, so that a config that no longer fits the schema can still be shown and corrected. */
  async get(id: string) {
    const doc = await this.docs.get(id);
    return doc && { raw: doc.value as Record<string, unknown>, etag: doc.etag };
  }
  /** Stores the config as given, so that defaults keep following the code. `etag` undefined means the tenant must be new. */
  async put(raw: Record<string, unknown>, etag: string | undefined) {
    const { id } = parseTenant(raw, "tenant");
    try {
      await this.docs.put(id, raw, etag ? { ifMatch: etag } : { ifAbsent: true });
    } catch (e) {
      if (!(e instanceof PreconditionFailed)) throw e;
      throw new Error(etag ? `tenant ${id} was changed by someone else; try again` : `tenant ${id} already exists`);
    }
  }
  remove(id: string) {
    return this.docs.delete(id);
  }
}

/** Reads *.json from a directory instead of the registry, for local work and CI. */
export class TenantDirectory implements TenantSource {
  constructor(private dir: string) {}
  async list() {
    return readdirSync(this.dir)
      .filter((f) => f.endsWith(".json"))
      .sort()
      .map((f) => parseTenant(JSON.parse(readFileSync(join(this.dir, f), "utf8")), f));
  }
}

export async function openRegistry(): Promise<TenantRegistry> {
  const region = process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? process.env.CDK_DEFAULT_REGION;
  let bucket = process.env.CMS_REGISTRY_BUCKET;
  if (!bucket) {
    try {
      const r = await new SSMClient({ region }).send(new GetParameterCommand({ Name: REGISTRY_PARAMETER }));
      bucket = r.Parameter!.Value!;
    } catch (e) {
      if ((e as Error).name !== "ParameterNotFound") throw e;
      throw new Error("no tenant registry in this account and region; create it with: npm run cms -- init");
    }
  }
  return new TenantRegistry(new S3Store(new S3Client({ region }), bucket));
}

export const openTenants = async (): Promise<TenantSource> =>
  process.env.CMS_TENANTS_DIR ? new TenantDirectory(process.env.CMS_TENANTS_DIR) : openRegistry();
