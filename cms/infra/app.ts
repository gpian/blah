/**
 * CDK app. Context:
 *   -c registry=true     only the tenant registry stack
 *   -c tenants=acme,foo  only these tenants (default: every tenant in the registry)
 *
 * Tenants come from the registry, or from the *.json files in CMS_TENANTS_DIR when it is set.
 * Normally run through `npm run cms`.
 */
import { App, Tags } from "aws-cdk-lib";
import { openTenants, stackName } from "../src/tenants.ts";
import { RegistryStack } from "./registry-stack.ts";
import { TenantStack } from "./tenant-stack.ts";

const app = new App();
const account = process.env.CDK_DEFAULT_ACCOUNT;
const region = process.env.CDK_DEFAULT_REGION;

if (String(app.node.tryGetContext("registry")) === "true") {
  new RegistryStack(app, "CmsRegistry", { env: { account, region }, description: "CMS tenant registry" });
} else {
  const all = await (await openTenants()).list();
  const wanted = (app.node.tryGetContext("tenants") as string | undefined)?.split(",");
  const unknown = (wanted ?? []).filter((id) => !all.some((t) => t.id === id));
  if (unknown.length) throw new Error(`unknown tenant: ${unknown.join(", ")}`);

  for (const tenant of all.filter((t) => !wanted || wanted.includes(t.id))) {
    const stack = new TenantStack(app, stackName(tenant.id), {
      tenant,
      env: { account: tenant.account ?? account, region: tenant.region ?? region },
      description: `CMS for ${tenant.id}`,
    });
    Tags.of(stack).add("cms-tenant", tenant.id);
    for (const [k, v] of Object.entries(tenant.tags)) Tags.of(stack).add(k, v);
  }
}
